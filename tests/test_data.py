import json, unittest, tempfile, copy, contextlib, io
from pathlib import Path
from scripts import refresh as r

class Archive(unittest.TestCase):
    def test_live_copy(self):
        data=(r.DATA/'edition.json').read_bytes()
        log=json.loads((r.DATA/'history/index.json').read_text())
        status=json.loads((r.DATA/'status.json').read_text())
        self.assertEqual(r.digest(data),status['sha256'])
        self.assertEqual(status['sha256'],log[-1]['sha256'])
        self.assertEqual((r.DATA/'history'/log[-1]['file']).read_bytes(),data)
        e=json.loads(data)
        self.assertGreaterEqual(status['institutions'],240)
        self.assertGreaterEqual(status['permit_rows'],1250)
        self.assertIn('Conestoga',e['permits']['items'][e['enrolment']['places']['152']['permit']]['name'])
        y,m=map(int,e['permits']['through'].split('-'))
        self.assertTrue(all(len(x['values'])==13*(len(e['permits']['years'])-1)+1+m for x in e['permits']['items']))
    def test_coordinates_and_suppression(self):
        geo={'1':['1','Canada','','1','','','','']}
        def make(col,n):
            return ['2024/2025','Canada','',r.LEVEL,'Total, institution type','Total, registration status','Total, instructional program',r.STATUS[col],'Total, gender','Number','223','units','0','v1',f'1.1.1.1.1.{col+1}.1',str(n),'x' if n=='' else '','','','0']
        rows=[make(i,n) for i,n in enumerate([42,30,12,''])]
        self.assertEqual(r.enrolments(rows,geo)['places']['1']['values']['2024'],[42,30,12,None])
        with self.assertRaises(ValueError):r.enrolments(rows+rows,geo)
        with self.assertRaises(ValueError):r.enrolments([make(0,-3)],geo)
    def test_promotion(self):
        d=json.loads((r.DATA/'edition.json').read_bytes())
        s,p=d['enrolment'],d['permits']
        cfg=copy.deepcopy(r.CFG)
        with tempfile.TemporaryDirectory() as td, contextlib.redirect_stdout(io.StringIO()):
            folder=Path(td)
            def save():r.publish(s,p,{},'2026-12-24T00:00:00Z',folder,cfg)
            save()
            original=(folder/'edition.json').read_bytes()
            save()
            cfg['presets']['10']='Another school'
            save()
            log=json.loads((folder/'history/index.json').read_text())
            self.assertEqual(len(log),2)
            self.assertEqual(original,(folder/'history'/log[0]['file']).read_bytes())
            current=(folder/'edition.json').read_bytes()
            p['through']='2000-01'
            with self.assertRaises(ValueError):save()
            self.assertEqual(current,(folder/'edition.json').read_bytes())

class PartialCheck(unittest.TestCase):
    def test_stored_permits_keep_original_date(self):
        data=json.loads((r.DATA/'edition.json').read_bytes())
        with tempfile.TemporaryDirectory() as temp,contextlib.redirect_stdout(io.StringIO()):
            root=Path(temp)
            r.publish(data['enrolment'],data['permits'],{},'2027-02-01',folder=root,permit_check='2027-01-01')
            s=json.loads((root/'status.json').read_text())
            self.assertTrue(s['ircc_cached'])
            self.assertEqual(s['checked_at'],'2027-01-01')
            self.assertEqual(s['statcan_checked_at'],'2027-02-01')
