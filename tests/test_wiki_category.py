import unittest
from pathlib import Path

from content_pipeline import wiki_category


class WikiCategoryTests(unittest.TestCase):
    def test_accepts_known_categories(self):
        for value, expected in (("General", "general"), (" tech ", "tech"), ("", "general"), (None, "general")):
            self.assertEqual(wiki_category({"category": value}, Path("note.md")), expected)
        self.assertEqual(wiki_category({}, Path("note.md")), "general")

    def test_rejects_a_third_category(self):
        with self.assertRaisesRegex(ValueError, "note.md.*'law'"):
            wiki_category({"category": "Law"}, Path("note.md"))


if __name__ == "__main__":
    unittest.main()
