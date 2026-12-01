import copy
import json
import unittest
from pathlib import Path
from football_editorial_preflight import validate

class Preflight(unittest.TestCase):
    def setUp(self):
        self.path=Path(".football-editorial/2026-12-01-cfb.json")
        self.data=json.loads(self.path.read_text())
    def check(self,data):
        validate(data,self.path.name)
    def test_canonical_current_package(self):
        self.check(self.data)
    def test_proposal_only(self):
        self.data.pop("selection")
        self.data.pop("preparation")
        self.check(self.data)
    def test_bottom_line_array(self):
        b=self.data["preparation"]["editorial"]["breakdown"]
        b["bottom_line"]=[b["bottom_line"]]
        with self.assertRaises(ValueError): self.check(self.data)
    def test_choice_identity(self):
        self.data["selection"]["player_id"]="unknown"
        with self.assertRaises(ValueError): self.check(self.data)
    def test_duplicate_stats(self):
        s=self.data["preparation"]["spotlight"]["stats"]
        s[1]["label"]=s[0]["label"]
        with self.assertRaises(ValueError): self.check(self.data)
    def test_missing_rank(self):
        self.data["preparation"]["game"].pop("home_rank")
        with self.assertRaises(ValueError): self.check(self.data)
    def test_owner_header(self):
        self.data["preparation"]["game"]["header_asset_path"]="/bogus"
        with self.assertRaises(ValueError): self.check(self.data)
    def test_not_direct_video(self):
        self.data["preparation"]["spotlight"]["highlight_url"]="https://www.youtube.com/results?search_query=player"
        with self.assertRaises(ValueError): self.check(self.data)

if __name__=="__main__": unittest.main()
