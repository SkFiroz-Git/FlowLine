# Flowline

Turn Python code into an interactive flowchart. Edit on the left, follow the chart on the right, and export a complete diagram for notes, assignments or documentation.

Flowline uses Python's built-in AST parser and a local browser window. It works offline with **Python 3.10 or newer** and a modern desktop browser. Python 3.11 with Chrome or Edge is a good starting point. No pip installs, Graphviz, Node.js or virtual environment are required.

## Start on Windows

1. Right-click the ZIP and choose **Extract All**.
2. Open the extracted **Flowline** folder. Keep the `ui` folder next to the Python files.
3. Double-click **Start.bat**. Leave the terminal window open while you work.
4. Your browser opens with a working example. If it does not open automatically, copy the full local link from the terminal into your browser.
5. When finished, save your code, close the tab, then press **Ctrl+C** in the terminal. If Windows asks whether to terminate the batch job, enter **Y**.

6. Open Flowline.py in VS Code and click Run Python File, or run python Flowline.py in your terminal to launch the application in your default browser.

If Python is missing, install it from [Python for Windows](https://www.python.org/downloads/windows/). Enable the launcher or add Python to PATH during installation. Reopen the terminal and check with `py -3 --version`.

## Try it in one minute

1. In the delivery example, click **Walk through** and choose **Next** twice.
2. The highlighted diamond asks whether the subtotal is at least 500. For 650, choose **Yes**. The editor highlights the line that sets shipping to zero.
3. Click the back arrow, then **No** to explore the alternative. Click **Stop** to return to the full chart.
4. Choose **Examples → Function and returns**. Use the dropdown beside **Flowchart** to switch between the module and the body of `grade`.
5. Choose **Export → PNG image** to save a chart for your notes.

You control the walkthrough. Flowline doesn't calculate values, evaluate conditions or run pasted code. It shows the paths you choose, including choices that might be impossible for a particular input.

## Work with your code

- Click **New** for a blank editor or **Open** to read a UTF-8 Python file. You can also drag a file onto the page. To replace the example, click inside the editor, press **Ctrl+A**, then **Ctrl+V**.
- The preview updates after a short typing pause. If Python finds a syntax error, click **Go to line** and correct it. Export resumes when the chart is valid.
- Click a chart shape to find its line. Click a line number to bring the matching shape into view. Blank lines and comments have no shape.
- Drag the divider to resize the panels. Drag the chart to pan, use the mouse wheel or **− / +** to zoom, click the percentage for 100%, or select **Fit**. The expand icon hides the editor. Press **Esc** to leave the walkthrough or expanded view.
- If the footer shows **notes**, open them to check for simplified paths, shortened labels or unreachable statements.
- **Save .py** opens a save dialog where supported. Other browsers download a UTF-8 copy. Check your Downloads folder before closing the app. The unsaved indicator can remain after a download because the browser cannot confirm it was saved. Opening a file does not give the app ongoing write access to that file.
- Save changes before refreshing, closing the tab or switching examples. There is no automatic draft recovery. Keep your own Python files in a separate folder from the app.

| Shortcut | Action |
| --- | --- |
| Ctrl+O | Open source |
| Ctrl+S | Save a Python copy |
| Alt+N | New document |
| Tab / Shift+Tab | Indent or unindent |
| Ctrl+Z / Ctrl+Y | Browser undo or redo on Windows |
| Ctrl+P | Print the current valid chart |
| Esc | Close menus, stop the walkthrough or leave expanded view |

## Export

| Format | Best use |
| --- | --- |
| PNG | Insert a white-background image into a document or slides. Very large charts are scaled down. |
| SVG | Zoom without losing detail. Recommended for large charts. |
| Print / Save PDF | Use the browser print dialog. Choose **Save as PDF** and landscape orientation for wide diagrams. |

Exports include the whole selected chart, independent of pan and zoom. They omit the editor, grid and selection highlight. Check the chart notes before sharing. Diagram text and SVG tooltips can contain literals from your source, including sensitive information.

## Run from VS Code or a terminal

Open the extracted Flowline folder in VS Code. Choose **Terminal → New Terminal**. On Windows, run one command below.

```powershell
py -3 flowline.py
```

To select Python 3.11 explicitly or start with an existing file, use this form with your own path.

```powershell
py -3.11 flowline.py "D:\Study\Python\loops.py"
```

On macOS or Linux, use `python3 flowline.py`. Add `--no-browser` to print the local link without opening a tab.

## What the diagram represents

- A rectangle represents a statement. A parallelogram marks recognized input or output. A diamond marks a decision or loop. A pill marks a start or exit. Small dots join paths.
- Flowline handles assignments, calls, `if / elif / else`, `for`, `while`, loop `else`, `break`, `continue`, `return`, `raise`, and common `match` patterns. It skips unreachable statements after definite exits.
- Module view shows definitions as single statements. Select a function, nested function or method to examine its body independently. Calls, comprehensions, expressions, decorators and class initialization are not expanded. The tool does not simulate recursion, generators or asynchronous scheduling.
- A basic `try / except` chart groups possible exceptions at the start of the block. It cannot locate the failing statement. A `try` containing `finally` or `except*` is summarized as one block that can continue. A `with` block shows its normal path. These simplifications can omit exits or cleanup behavior.
- Labels come from Python's parser, which may normalize quotes, parentheses and spacing. Long labels are abbreviated. Check the original source for exact text.
- Limits are 256 KiB, 6,000 lines, 220 statements per view and 16 levels of nesting. Complex charts may have crossing connectors. Use the function selector or paste a smaller section for readability. Syntax depends on your installed Python version.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| The tab says it cannot connect | Run the launcher again and use the new link. The port and address suffix change on each launch. |
| An empty page opens from the ui folder | Start the Python launcher. The HTML file needs the local server. |
| The chart shows only a function definition | Choose the function in the dropdown next to **Flowchart**. |
| The preview pauses while typing | Complete the statement and check indentation. A standalone `return` needs its enclosing function. |
| A large diagram looks tiny | Use the expand button, zoom in and drag, or export SVG. |
| Source file cannot be opened | Save it as UTF-8 in VS Code and check the size limit. |
| Save or copy is blocked | Check browser download permissions or select the editor text and copy it manually. |

## Project files and tests

The server listens only on `127.0.0.1`. The interface sends source to that local Python process for parsing and syntax validation. It needs no external service. Use trusted study files because unusually complex source can exhaust parser resources.

| File | Responsibility |
| --- | --- |
| `Start.bat` | Windows launcher and Python version check |
| `flowline.py` | Local server, command-line arguments and browser launch |
| `engine.py` | AST parsing, scope selection and control flow |
| `ui/index.html` and `ui/style.css` | Editor and chart interface |
| `ui/app.js` | Editing, walkthrough, zoom and export |
| `ui/chart.js` | Diagram layout, connectors and SVG rendering |
| `tests/test_engine.py` | Python parser and local server regression tests |

From the project folder, run `py -3 -m unittest discover -s tests -v` on Windows or `python3 -m unittest discover -s tests -v` on macOS or Linux.
