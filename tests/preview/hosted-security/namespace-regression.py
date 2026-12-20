#!/usr/bin/python3
"""Exercise the driver's namespace guard without requiring privileged users."""
import ast
import os
from pathlib import Path
import re
import tempfile

source = Path(__file__).with_name("driver.py")
tree = ast.parse(source.read_text(encoding="utf-8"))
functions = [item for item in tree.body if isinstance(item, ast.FunctionDef) and
             item.name in ("require", "assert_attestation_namespace")]
assert len(functions) == 2
scope = {"Path": Path, "re": re}
exec(compile(ast.Module(body=functions, type_ignores=[]), str(source), "exec"), scope)
check = scope["assert_attestation_namespace"]

with tempfile.TemporaryDirectory(prefix="tk-attestation-regression-") as directory:
    check(empty=True, directory=directory, expected_uid=os.getuid())
    contaminant = Path(directory) / "fd-sentinel"
    contaminant.write_text("synthetic-only\n", encoding="ascii")
    try:
        check(directory=directory, expected_uid=os.getuid())
    except RuntimeError as error:
        assert str(error) == "ATTESTATION_NAMESPACE_CONTAMINATED"
    else:
        raise AssertionError("between-phase contamination accepted")
    contaminant.unlink()
    record = Path(directory) / "2147000000-1.json"
    record.write_text("{}\n", encoding="ascii")
    record.chmod(0o600)
    check(directory=directory, expected_uid=os.getuid())
