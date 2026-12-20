"""Translate Python source into a structured, JSON-friendly flowchart."""
import ast
import io
import tokenize

MAX_BYTES = 256 * 1024
MAX_NODES = 220
MAX_DEPTH = 16


class Scopes(ast.NodeVisitor):
    def __init__(self):
        self.path = []
        self.items = {}

    def visit_FunctionDef(self, node):
        self.path.append(node.name)
        self.items[".".join(self.path) + f"  (L{node.lineno})"] = node
        self.generic_visit(node)
        self.path.pop()

    visit_AsyncFunctionDef = visit_FunctionDef

    def visit_ClassDef(self, node):
        self.path.append(node.name)
        self.generic_visit(node)
        self.path.pop()


def label(node):
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
        return ("async " if isinstance(node, ast.AsyncFunctionDef) else "") + f"def {node.name}({ast.unparse(node.args)})"
    if isinstance(node, ast.ClassDef):
        return f"class {node.name}"
    return ast.unparse(node)


def contains_call(node, name):
    return any(isinstance(n, ast.Call) and isinstance(n.func, ast.Name)
               and n.func.id == name for n in ast.walk(node))


class Builder:
    """Each block reports every possible way control can leave the block."""
    def __init__(self):
        self.count = 0
        self.notes = []
        self.unreachable = []

    def block(self, statements, depth=0):
        if depth > MAX_DEPTH:
            raise ValueError("More than 16 nested blocks. Select a smaller function or paste a shorter section.")
        result, exits = [], {"next"}
        for stmt in statements:
            if "next" not in exits:
                self.unreachable.append(stmt.lineno)
                break
            self.count += 1
            if self.count > MAX_NODES:
                raise ValueError("Over 220 statements in this view. Select a function or paste a shorter section.")
            item, ways = self.statement(stmt, depth)
            result.append(item)
            exits = (exits - {"next"}) | ways
        return result, exits

    def statement(self, s, depth):
        item = {"line": s.lineno, "kind": "process"}
        ways = {"next"}
        if isinstance(s, (ast.If, ast.For, ast.AsyncFor, ast.While)):
            is_if = isinstance(s, ast.If)
            infinite = isinstance(s, ast.While) and isinstance(s.test, ast.Constant) and s.test.value is True
            if isinstance(s, (ast.For, ast.AsyncFor)):
                text = ("async " if isinstance(s, ast.AsyncFor) else "") + f"for {ast.unparse(s.target)} in {ast.unparse(s.iter)}"
                item["iteration"] = True
            else:
                text = ast.unparse(s.test)
            body, left = self.block(s.body, depth+1)
            other, right = self.block([] if infinite else s.orelse, depth+1)
            if is_if:
                ways = left | right
            else:
                ways = (left - {"next", "break", "continue"}) | (set() if infinite else right)
                if "break" in left:
                    ways.add("next")
            item.update(kind="if" if is_if else "loop", text=text, body=body,
                        other=other, infinite=infinite, falls="next" in ways, breaks="break" in left)
        elif isinstance(s, (ast.With, ast.AsyncWith)):
            item.update(kind="context", text=("async " if isinstance(s, ast.AsyncWith) else "") +
                        "with " + ", ".join(ast.unparse(i) for i in s.items))
            item["body"], ways = self.block(s.body, depth+1)
            self.notes.append(f"Line {s.lineno} shows the normal with path. Cleanup and suppressed exceptions are omitted.")
        elif isinstance(s, ast.Match):
            # Test cases in order. A final unguarded wildcard always matches.
            if len(s.cases) + depth > MAX_DEPTH:
                raise ValueError("Too many match cases for this view. Paste a smaller section.")
            self.count += len(s.cases)
            if self.count > MAX_NODES:
                raise ValueError("Too many statements. Try a smaller section.")
            tail = []
            for case in reversed(s.cases):
                body, exits = self.block(case.body, depth+1)
                pattern = case.pattern
                text = "case " + ast.unparse(pattern)
                if case.guard:
                    text += " if " + ast.unparse(case.guard)
                if isinstance(pattern, ast.MatchAs) and pattern.pattern is None and not case.guard:
                    tail = [dict(kind="process", text=text, line=pattern.lineno)] + body
                    ways = exits
                else:
                    ways |= exits
                    tail = [dict(kind="if", text=text, line=pattern.lineno, body=body,
                                 other=tail, falls="next" in ways)]
            item.update(kind="context", text="match " + ast.unparse(s.subject), body=tail)
        elif isinstance(s, ast.Try) and not s.finalbody:
            if len(s.handlers) + depth > MAX_DEPTH:
                raise ValueError("Too many exception handlers. Paste a smaller section.")
            normal, ways = self.block(s.body, depth+1)
            if "next" in ways and s.orelse:
                extra, more = self.block(s.orelse, depth+1)
                normal.extend(extra)
                ways = (ways - {"next"}) | more
            tail = [dict(kind="raise", text="Propagate exception", line=s.lineno)]
            caught = {"raise"}
            for handler in reversed(s.handlers):
                self.count += 1
                if self.count > MAX_NODES:
                    raise ValueError("Too many statements. Try a smaller section.")
                body, exits = self.block(handler.body, depth+1)
                if handler.type is None:
                    tail = [dict(kind="process", text="except", line=handler.lineno)] + body
                    caught = exits
                else:
                    caught |= exits
                    text = "except " + ast.unparse(handler.type)
                    if handler.name:
                        text += " as " + handler.name
                    tail = [dict(kind="if", text=text, line=handler.lineno, body=body,
                                 other=tail, falls="next" in caught)]
            ways |= caught
            item.update(kind="if", text="Exception in try?", body=tail, other=normal,
                        falls="next" in ways)
            self.notes.append(f"Line {s.lineno} groups exception paths at the try entry. "
                              "Yes goes directly to the handlers. No follows the body and any else clause. "
                              "The exact point of failure is unknown.")
        elif isinstance(s, (ast.Try, getattr(ast, "TryStar", ast.Try))):
            item.update(kind="summary", text=f"try block  (lines {s.lineno}–{s.end_lineno})")
            self.notes.append(f"Line {s.lineno} groups a try block with finally or except*. "
                              "Internal paths and jumps are omitted. The chart assumes it can finish normally.")
        else:
            item["text"] = label(s)
            if isinstance(s, (ast.Return, ast.Raise, ast.Break, ast.Continue)):
                item["kind"] = type(s).__name__.lower()
                ways = {item["kind"]}
            elif isinstance(s, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                item["kind"] = "definition"
            elif isinstance(s, ast.Expr) and contains_call(s, "print"):
                item["kind"] = "output"
            elif contains_call(s, "input"):
                item["kind"] = "input"
        return item, ways


def analyze(source, selected="Module"):
    if len(source.encode("utf-8")) > MAX_BYTES or source.count("\n") >= 6000:
        raise ValueError("Use a file under 256 KiB and up to 6,000 lines.")
    if not source.strip():
        return {"empty": True, "scopes": ["Module"]}
    tree = ast.parse(source, filename="<editor>")
    # Check context errors (for example, a break outside a loop). Never execute it.
    compile(tree, "<editor>", "exec", dont_inherit=True)
    if not tree.body:
        return {"empty": True, "scopes": ["Module"]}
    scopes = Scopes()
    scopes.visit(tree)
    names = ["Module", *scopes.items]
    if selected not in names:
        # Keep the same function selected if an edit moved its definition.
        matches = [k for k in scopes.items if k.rsplit("  (L", 1)[0] == selected.rsplit("  (L", 1)[0]]
        selected = matches[0] if len(matches) == 1 else "Module"
    root = scopes.items.get(selected, tree)
    builder = Builder()
    view = {"scopes": names, "selected": selected, "start": getattr(root, "lineno", 0)}
    try:
        body, exits = builder.block(root.body)
    except ValueError as exc:
        return dict(view, error=str(exc))
    if builder.unreachable:
        builder.notes.append("Unreachable code skipped from line " + ", ".join(map(str, builder.unreachable)) + ".")
    return dict(view, body=body, falls="next" in exits, notes=builder.notes, count=builder.count)


def read_python(raw):
    encoding, _ = tokenize.detect_encoding(io.BytesIO(raw).readline)
    return raw.decode(encoding)
