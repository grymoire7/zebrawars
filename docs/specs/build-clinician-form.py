#!/usr/bin/env python3
"""Build a fillable PDF of the clinician questionnaire.

Reads clinician-brief-nih.md (the source of truth, left untouched), swaps the
printed answer devices for PDF form fields, and runs pandoc + pdflatex:

  - each "☐" becomes a check box
  - each run of underscores becomes a one-line text field
  - \\writeone / \\writelines become a multi-line "Notes" text field

Usage (from anywhere):
  python3 docs/specs/build-clinician-form.py

Output: docs/specs/clinician-brief-nih-form.pdf
The clinician fills it in Acrobat, Preview or a browser, saves, and emails it back.
"""

import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "clinician-brief-nih.md"
OUT = HERE / "zebra-wars-questions.pdf"

# LaTeX for the form widgets. Counters give every field a unique name.
FORM_HEADER = [
    r"\usepackage{hyperref}",
    r"\AtBeginDocument{\begin{Form}}\AtEndDocument{\end{Form}}",
    r"\newcounter{cbn}\newcounter{tfn}\newcounter{ntn}",
    r"\newcommand{\cb}{\stepcounter{cbn}\raisebox{-0.1em}[0.7em][0pt]{\CheckBox[name=check\thecbn,width=0.8em,height=0.8em,borderwidth=0.5,bordercolor=0.35 0.35 0.35,backgroundcolor=0.94 0.96 1]{}}}",
    r"\newcommand{\tf}[1]{\stepcounter{tfn}\raisebox{-0.25em}[0.7em][0pt]{\TextField[name=text\thetfn,width=#1,height=1.1em,bordercolor=0.35 0.35 0.35,backgroundcolor=0.94 0.96 1]{}}}",
    r"\newcommand{\notes}[1]{\par\vspace{0.25cm}\noindent{\small\itshape Notes (optional)}\par\stepcounter{ntn}\noindent\TextField[name=notes\thentn,multiline,width=\textwidth,height=#1,bordercolor=0.6 0.6 0.6,backgroundcolor=0.94 0.96 1]{}\par\vspace{0.3cm}}",
    r"\newcommand{\writelines}{\notes{1.4cm}}",
    r"\newcommand{\writeone}{\notes{1.4cm}}",
]


def underscore_field(match: re.Match) -> str:
    # about 0.25 cm per underscore, never wider than the line
    width_cm = min(len(match.group(0)) * 0.25, 12)
    return rf"\tf{{{width_cm:.1f}cm}}"


def convert(text: str) -> str:
    # HTML comments are notes for us, not for the printed form.
    text = re.sub(r"<!--.*?-->\n?", "", text, flags=re.S)

    out = []
    for line in text.split("\n"):
        # Drop the old rule-drawing macros; the form versions replace them.
        if r"\newcommand{\writelines}" in line or r"\newcommand{\writeone}" in line:
            continue
        out.append(line)
    text = "\n".join(out)

    # Add the form macros to header-includes and wrap the body in a Form.
    text = text.replace(
        "header-includes:\n",
        "header-includes:\n" + "".join(f"  - {l}\n" for l in FORM_HEADER),
        1,
    )
    # Only the body: the header declares the ☐ glyph for LaTeX and must keep it.
    head, sep, body = text.partition("# Zebra Wars")
    # Gap between one option's label and the next box (pandoc eats the plain space).
    body = re.sub(r"(?<=[^\s|]) ☐", r"\\hspace{1.2em}\\cb{}", body)
    body = body.replace("☐", r"\cb{}")
    body = re.sub(r"_{3,}", underscore_field, body)
    return head + sep + body


def main() -> int:
    converted = convert(SRC.read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as tmp:
        tmp_md = Path(tmp) / "clinician-brief-nih-form.md"
        tmp_md.write_text(converted, encoding="utf-8")
        result = subprocess.run(
            [
                "pandoc",
                "-f",
                "markdown+raw_tex",
                "--pdf-engine=pdflatex",
                "-o",
                str(OUT),
                str(tmp_md),
            ],
            cwd=tmp,
        )
    if result.returncode == 0:
        print(f"wrote {OUT}")
    return result.returncode


if __name__ == "__main__":
    sys.exit(main())
