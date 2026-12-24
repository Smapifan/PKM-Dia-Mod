#!/usr/bin/env python3
"""PKM Game Studio v0.1 project packager. Native platform runtimes are future work."""
from __future__ import annotations
import argparse, json, sys, zipfile
from pathlib import Path

NATIVE = {"gba", "nds", "android", "desktop"}

def load_project(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Cannot read project JSON: {exc}")
    if data.get("schemaVersion") != 1:
        raise SystemExit("Unsupported or missing schemaVersion (expected 1).")
    if data.get("engine") != "original":
        raise SystemExit("This build profile requires engine='original'.")
    if not isinstance(data.get("creatures", []), list) or not isinstance(data.get("maps", []), list):
        raise SystemExit("creatures and maps must be arrays.")
    for creature in data.get("creatures", []):
        if not creature.get("name"):
            raise SystemExit("Every creature needs a name.")
        for stat in ("hp", "attack", "defense"):
            if not isinstance(creature.get(stat), (int, float)) or creature[stat] < 1:
                raise SystemExit(f"Creature {creature['name']}: {stat} must be >= 1.")
    return data

def build_project(source: Path, data: dict, output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    assets_dir = source.parent / "assets"
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("project.json", json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        if assets_dir.is_dir():
            for item in sorted(assets_dir.rglob("*")):
                if item.is_file():
                    archive.write(item, item.relative_to(source.parent).as_posix())
    print(f"Built project package: {output}")

def main() -> int:
    parser = argparse.ArgumentParser(description="PKM Game Studio build tool")
    parser.add_argument("project", type=Path, help="Path to project.json")
    parser.add_argument("--target", choices=["project", *sorted(NATIVE)], default="project")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    data = load_project(args.project)
    if args.target != "project":
        print(f"Target '{args.target}' is configured in project metadata but its native runtime/toolchain is not implemented in v0.1.", file=sys.stderr)
        print("No ROM/APK/executable was generated. Use --target project for the working project package.", file=sys.stderr)
        return 2
    output = args.output or args.project.with_suffix(".pkmgame")
    build_project(args.project, data, output)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
