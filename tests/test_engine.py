"""Run with python -m unittest discover -s tests from the Flowline folder."""
import json
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory

from engine import analyze
from flowline import make_server


class ChartTests(unittest.TestCase):
    def test_input_and_output(self):
        view = analyze("name = input('Name')\nprint(name)")
        self.assertEqual([s["kind"] for s in view["body"]], ["input", "output"])

    def test_does_not_execute_source(self):
        with TemporaryDirectory() as folder:
            destination = Path(folder, "should-not-exist")
            analyze(f"open({str(destination)!r}, 'w').write('hello')")
            self.assertFalse(destination.exists())

    def test_functions_and_methods_are_separate(self):
        src = "class A:\n    def f(self):\n        return 7\nprint('done')"
        data = analyze(src)
        self.assertEqual(data["scopes"], ["Module", "A.f  (L2)"])
        self.assertEqual(len(data["body"]), 2)
        function = analyze("\n" + src, data["scopes"][1])
        self.assertEqual(function["body"][0]["kind"], "return")
        self.assertEqual(function["start"], 3)
        self.assertFalse(function["falls"])

    def test_early_exits_and_skipped_statements(self):
        src = "def f(x):\n if x: return 1\n else: raise ValueError\n print('dead')"
        view = analyze(src, "f  (L1)")
        self.assertFalse(view["falls"])
        self.assertEqual(len(view["body"]), 1)
        self.assertIn("4", view["notes"][0])

    def test_for_else_and_jumps(self):
        loop = analyze("for x in items:\n if x: continue\n break\nelse: print('empty')")["body"][0]
        self.assertTrue(loop["breaks"])
        self.assertEqual(loop["other"][0]["kind"], "output")
        self.assertEqual(loop["body"][0]["body"][0]["kind"], "continue")

    def test_inner_break_does_not_exit_outer_loop(self):
        result = analyze("while True:\n while True: break\nprint('dead')")
        self.assertFalse(result["falls"])
        self.assertFalse(result["body"][0]["breaks"])
        self.assertEqual(len(result["body"]), 1)

    def test_break_escapes_infinite_loop(self):
        result = analyze("while True:\n if stop: break\n work()\nprint('done')")
        self.assertTrue(result["falls"])
        self.assertEqual(result["body"][1]["kind"], "output")

    def test_match_cases(self):
        data = analyze("match n:\n case 1: print('one')\n case _: print('other')")
        cases = data["body"][0]["body"]
        self.assertEqual(cases[0]["text"], "case 1")
        self.assertEqual(cases[0]["other"][0]["text"], "case _")

    def test_exception_routes(self):
        data = analyze("try: load()\nexcept OSError: recover()\nelse: show()")
        choice = data["body"][0]
        self.assertTrue(data["notes"])
        self.assertEqual(choice["body"][0]["text"], "except OSError")
        self.assertEqual(choice["other"][-1]["text"], "show()")

    def test_finally_is_explained(self):
        data = analyze("try: work()\nfinally: cleanup()")
        self.assertEqual(data["body"][0]["kind"], "summary")
        self.assertIn("finally", data["notes"][0])

    def test_invalid_syntax(self):
        for snippet in ["break", "return 1", "if x\n    print(x)", "  x = 1"]:
            with self.subTest(snippet=snippet), self.assertRaises(SyntaxError):
                analyze(snippet)

    def test_empty_and_limits(self):
        self.assertTrue(analyze("# a note")["empty"])
        self.assertIn("error", analyze("x=0\n"*221))
        self.assertEqual(analyze("x=0\n"*220)["count"], 220)
        with self.assertRaises(ValueError):
            analyze("#"*262145)


class LocalServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = make_server()
        cls.worker = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.worker.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.worker.join()

    def request(self, route, source=None, origin=None):
        client = HTTPConnection(self.server.host, timeout=5)
        try:
            if source is None:
                client.request("GET", route)
            else:
                client.request("POST", route, json.dumps({"source": source}), {
                    "Content-Type": "application/json",
                    "Origin": origin or "http://" + self.server.host,
                })
            response = client.getresponse()
            return response.status, response.read()
        finally:
            client.close()

    def test_ui_assets_available(self):
        for asset in ("", "initial", "app.js", "chart.js", "style.css"):
            status, content = self.request(self.server.prefix + asset)
            self.assertEqual(status, 200)
            self.assertTrue(content)

    def test_unknown_routes_and_origins(self):
        self.assertEqual(self.request("/")[0], 404)
        self.assertEqual(self.request(self.server.prefix + "../engine.py")[0], 404)
        status, _ = self.request(self.server.prefix + "analyze", "x=7", "https://example.com")
        self.assertEqual(status, 403)

    def test_analysis_and_error_position(self):
        route = self.server.prefix + "analyze"
        status, body = self.request(route, "print('hello')")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["count"], 1)
        _, body = self.request(route, "x=1\nif x")
        self.assertEqual(json.loads(body)["line"], 2)
