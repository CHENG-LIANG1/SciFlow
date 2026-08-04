from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent

POSIX_LAUNCHERS = {
    "start-local.sh",
    "stop-local.sh",
    "start-local.command",
    "stop-local.command",
    "start-local-zh.sh",
    "start-local-en.sh",
    "stop-local-zh.sh",
    "stop-local-en.sh",
    "start-local-zh.command",
    "start-local-en.command",
    "stop-local-zh.command",
    "stop-local-en.command",
}

WINDOWS_LAUNCHERS = {
    "start-local.bat",
    "stop-local.bat",
    "start-local-zh.bat",
    "start-local-en.bat",
    "stop-local-zh.bat",
    "stop-local-en.bat",
}


def test_all_bilingual_local_launchers_exist() -> None:
    for filename in POSIX_LAUNCHERS | WINDOWS_LAUNCHERS:
        assert (ROOT / filename).is_file(), filename


def test_posix_launchers_are_executable() -> None:
    for filename in POSIX_LAUNCHERS:
        assert (ROOT / filename).stat().st_mode & 0o111, filename


def test_user_and_developer_guides_exist_in_both_languages() -> None:
    for language in ("zh-CN", "en"):
        assert (ROOT / "docs" / language / "USER_GUIDE.md").is_file()
        assert (ROOT / "docs" / language / "DEVELOPER_GUIDE.md").is_file()
