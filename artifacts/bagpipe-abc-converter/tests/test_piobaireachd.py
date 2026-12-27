import json
import re
import sys
import unittest
from pathlib import Path


PACKAGE_ROOT = Path(__file__).resolve().parents[1]
CONVERTER_ROOT = PACKAGE_ROOT / "public" / "converter"
FIXTURE_ROOT = PACKAGE_ROOT / "e2e" / "fixtures"
TOKEN_SPEC_PATH = CONVERTER_ROOT / "bww_abc" / "bww-tokens.json"

sys.path.insert(0, str(CONVERTER_ROOT))

from bww_abc.converter import convert, convert_file  # noqa: E402


ABC_PITCHES = {
    "LG": "G",
    "LA": "A",
    "B": "B",
    "C": "c",
    "D": "d",
    "E": "e",
    "F": "f",
    "HG": "g",
    "HA": "a",
}

EXPECTED_ABBREVIATIONS = {
    "pt": "T",
    "ptb": "T",
    "phtla": "T",
    "ptlg": "T",
    "ptbrea": "T",
    "ptbbrea": "T",
    "ptblg": "T",
    "phtlabrea": "T",
    "phtlg": "T",
    "pc": "c",
    "pcb": "c",
    "phcla": "c",
    "pclg": "c",
    "pcbrea": "c",
    "pcbbrea": "c",
    "pcblg": "c",
    "phclabrea": "c",
    "phclg": "c",
    "pl": "L",
    "plb": "L",
    "plbrea": "L",
    "plbbrea": "L",
    "phlla": "L",
    "phllabrea": "L",
}


def movement_records() -> list[dict[str, object]]:
    token_spec = json.loads(TOKEN_SPEC_PATH.read_text(encoding="utf-8"))
    families = {
        "Piobaireachd movements",
        "Piobaireachd movements over or under the next note",
    }
    return [
        item
        for item in token_spec["embellishments"]
        if item["family"] in families
    ]


def regular_embellishment_records() -> list[dict[str, object]]:
    token_spec = json.loads(TOKEN_SPEC_PATH.read_text(encoding="utf-8"))
    piobaireachd_families = {
        "Piobaireachd movements",
        "Piobaireachd movements over or under the next note",
    }
    return [
        item
        for item in token_spec["embellishments"]
        if item["family"] not in piobaireachd_families
    ]


def abc_pitches(sequence: str) -> str:
    return "".join(re.findall(r"[GABcdefga]", sequence))


class PiobaireachdConversionTests(unittest.TestCase):
    def test_dotted_rhythm_pairs_keep_expected_durations(self) -> None:
        cases = (
            (8, "Ar_8 'a C_16", "a>c"),
            (8, "Ar_16 C_8 'c", "a<c"),
            (16, "A_16 'a C_32", "a>c"),
            (16, "A_32 C_16 'c", "a<c"),
            (16, "Ar_8 'a C_16", "a2>c2"),
            (16, "Ar_16 C_8 'c", "a2<c2"),
        )

        for unit, music, expected in cases:
            with self.subTest(unit=unit, music=music):
                source = f"Bagpipe Music Writer Gold\n& 4_4 {music}\n"
                abc = convert(source, filename="dotted-pair.bww", unit=unit)

                self.assertIn(f"L:1/{unit}\nK:HP\n{expected}", abc)

    def test_every_reference_movement_converts_to_its_abc_pitch_sequence(self) -> None:
        movements = movement_records()
        self.assertEqual(len(movements), 116, "reference movement count changed")
        names = [item["name"] for item in movements]
        self.assertEqual(len(names), len(set(names)), "movement names must be unique")

        for movement in movements:
            with self.subTest(movement=movement["name"]):
                expected = "".join(
                    ABC_PITCHES[pitch] for pitch in movement["graces"]
                )
                source = (
                    "Bagpipe Music Writer Gold\n"
                    f"& 4_4 LA_4 {movement['name']} D_4 !t\n"
                )
                abc = convert(source, filename="movement.bww")
                grace_sequences = re.findall(r"\{([^{}]*)\}", abc)

                self.assertEqual(grace_sequences, [expected])
                self.assertIn(f"A2{{{expected}}}d2", abc)

    def test_all_piobaireachd_abbreviation_aliases_emit_the_expected_label(self) -> None:
        from bww_abc.grace_notes import PIOB_ABBREVIATIONS

        self.assertEqual(PIOB_ABBREVIATIONS, EXPECTED_ABBREVIATIONS)
        self.assertEqual(len(PIOB_ABBREVIATIONS), 24)

        for token, label in EXPECTED_ABBREVIATIONS.items():
            with self.subTest(token=token):
                source = f"Bagpipe Music Writer Gold\n& 4_4 LA_4 {token} D_4 !t\n"
                abc = convert(source, filename="abbreviation.bww")
                self.assertIn(f'_"{label}"A2d2', abc)

    def test_every_regular_embellishment_matches_reference_pitch_output(self) -> None:
        embellishments = regular_embellishment_records()
        self.assertEqual(len(embellishments), 247, "reference embellishment count changed")
        names = [item["name"] for item in embellishments]
        self.assertEqual(len(names), len(set(names)), "embellishment names must be unique")

        from bww_abc.grace_notes import GRACE

        for embellishment in embellishments:
            with self.subTest(embellishment=embellishment["name"]):
                expected = "".join(
                    ABC_PITCHES[pitch] for pitch in embellishment["graces"]
                )
                source = (
                    "Bagpipe Music Writer Gold\n"
                    f"& 4_4 LA_4 {embellishment['name']} D_4 !t\n"
                )
                abc = convert(source, filename="embellishment.bww")
                grace_sequences = re.findall(r"\{([^{}]*)\}", abc)

                self.assertIn(embellishment["name"], GRACE)
                self.assertEqual(len(grace_sequences), 1)
                self.assertEqual(abc_pitches(grace_sequences[0]), expected)

    def test_regular_thumb_and_half_doubling_variants_match_reference(self) -> None:
        variants = {
            "dblg": ("Doublings", "gGd"),
            "tdblg": ("Thumb doublings", "aGd"),
            "hdblg": ("Half doublings", "Gd"),
        }
        records_by_name = {
            item["name"]: item for item in regular_embellishment_records()
        }

        for token, (family, expected) in variants.items():
            with self.subTest(token=token):
                record = records_by_name[token]
                self.assertEqual(record["family"], family)
                self.assertEqual(
                    "".join(ABC_PITCHES[pitch] for pitch in record["graces"]),
                    expected,
                )
                source = f"Bagpipe Music Writer Gold\n& 4_4 LA_4 {token} D_4 !t\n"
                abc = convert(source, filename="variant.bww")
                grace_sequences = re.findall(r"\{([^{}]*)\}", abc)
                self.assertEqual(
                    [abc_pitches(sequence) for sequence in grace_sequences],
                    [expected],
                )

    def test_legacy_bmw_and_gold_bww_fixtures_convert_with_expected_music(self) -> None:
        expected_music = (
            'G2_"T"{eAfA}A2d2_"c"{GdGeAfA}e2_"L"f2 |'
        )
        expected_durations = "G A2d3e7//"
        expected_tie_across_barline = "G2- |\nG2 |"
        fixture_expectations = (
            ("legacy-piobaireachd.bmw", "Legacy Piobaireachd Fixture"),
            ("gold-piobaireachd.bww", "Gold Piobaireachd Fixture"),
        )

        for fixture_name, expected_title in fixture_expectations:
            with self.subTest(fixture=fixture_name):
                abc = convert_file(FIXTURE_ROOT / fixture_name)
                self.assertIn(f"T:{expected_title}", abc)
                self.assertIn("R:Test piobaireachd", abc)
                self.assertIn(expected_music, abc)
                self.assertIn(expected_durations, abc)
                if fixture_name == "legacy-piobaireachd.bmw":
                    music = abc.split("K:HP\n", 1)[1]
                    self.assertIn(expected_tie_across_barline, music)
                    self.assertEqual(music.count("-"), 1)
                else:
                    self.assertIn(expected_tie_across_barline, abc)


if __name__ == "__main__":
    unittest.main()
