import datetime as dt
import unittest
from football_editorial_recovery import week_of,eligible,same_current_handoff
class Recovery(unittest.TestCase):
    def test_central_open(self):
        self.assertIsNone(week_of(dt.datetime(2026,12,8,2,59,tzinfo=dt.timezone.utc)))
        self.assertEqual(str(week_of(dt.datetime(2026,12,8,3,0,tzinfo=dt.timezone.utc))),"2026-12-08")
    def test_only_current_scoped_push(self):
        r=dict(head_repository={"full_name":"repo"},status="completed",conclusion="failure",run_attempt=1,event="push",head_sha="a"*40,head_branch="editorial/2026-12-08-cfb-spotlight")
        self.assertTrue(eligible(r,"asset-ingest.yml","2026-12-08","repo"))
        self.assertFalse(eligible(r,"asset-ingest.yml","2026-12-01","repo"))
        self.assertFalse(eligible(dict(r,run_attempt=3),"asset-ingest.yml","2026-12-08","repo"))
        self.assertFalse(eligible(dict(r,event="workflow_dispatch"),"asset-ingest.yml","2026-12-08","repo"))
        self.assertTrue(eligible(dict(r,conclusion="cancelled"),"asset-ingest.yml","2026-12-08","repo"))
        self.assertFalse(eligible(dict(r,conclusion="success"),"asset-ingest.yml","2026-12-08","repo"))
        self.assertFalse(eligible(dict(r,conclusion="cancelled",run_attempt=3),"asset-ingest.yml","2026-12-08","repo"))
    def test_no_stale_or_unrelated_handoff(self):
        r={"head_sha":"a"*40}
        def git(*args):
            if args[0]=="show": return "b"*40
            if args[0]=="diff": return ".football-editorial/2026-12-08-cfb.json"
            return "blob"
        self.assertTrue(same_current_handoff(r,"2026-12-08",git))
        self.assertFalse(same_current_handoff(r,"2026-12-01",git))
        def stale(*args):
            return "old" if args[0]=="rev-parse" and args[1].startswith("a") else git(*args)
        self.assertFalse(same_current_handoff(r,"2026-12-08",stale))
    def test_safe_first_parent_merge_and_stale_merge(self):
        r={"head_sha":"a"*40}
        def git(*args):
            if args[0]=="show": return "b"*40+" "+"c"*40
            if args[0]=="diff":
                self.assertEqual(args[2],"b"*40)
                return ".football-editorial/2026-12-08-nfl.json"
            return "blob"
        self.assertTrue(same_current_handoff(r,"2026-12-08",git))
        def unrelated(*args):
            if args[0]=="diff": return ".football-editorial/2026-12-08-nfl.json\nsrc/app.ts"
            return git(*args)
        self.assertFalse(same_current_handoff(r,"2026-12-08",unrelated))
        def stale(*args):
            if args[0]=="rev-parse" and args[1].startswith("a"): return "old"
            return git(*args)
        self.assertFalse(same_current_handoff(r,"2026-12-08",stale))
if __name__=="__main__": unittest.main()
