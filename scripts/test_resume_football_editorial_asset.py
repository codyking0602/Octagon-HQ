import unittest
from resume_football_editorial_asset import scope
class Scope(unittest.TestCase):
    def setUp(self):
        self.branch="editorial/2026-12-08-cfb-spotlight"
        self.path=".asset-ingest/2026-12-08-cfb.json"
        self.dest="public/assets/football/weekly/2026-12-08/cfb/spotlight.webp"
        self.spec={"kind":"football-spotlight","week_of":"2026-12-08","sport":"cfb","destination":self.dest}
    def test_valid(self):
        self.assertEqual(scope(self.branch,self.spec,[self.path,self.dest],[self.path]),self.dest)
    def test_no_unrelated_files_or_wrong_sport(self):
        self.assertIsNone(scope(self.branch,self.spec,[self.path,self.dest,"src/app.ts"],[self.path]))
        self.assertIsNone(scope(self.branch.replace("cfb","nfl"),self.spec,[self.path,self.dest],[self.path]))
        self.assertIsNone(scope(self.branch,dict(self.spec,kind="football-game-header"),[self.path,self.dest],[self.path]))
if __name__=="__main__": unittest.main()
