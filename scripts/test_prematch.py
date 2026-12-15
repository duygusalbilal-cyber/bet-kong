import unittest
from unittest.mock import patch
import prematch as p

class Feed(unittest.TestCase):
    def test_kickoff(self):
        now=p.api.now()
        rows=[dict(id=str(n),start=(now+p.api.datetime.timedelta(minutes=n)).isoformat(),oH=2.5,cH=2.4) for n in [-1,0,1,2]]
        fixtures=[dict(fixtureId=r['id'],startTime=r['start'],bookmakerOdds={'bet365':{'suspended':i==3}}) for i,r in enumerate(rows)]
        with patch.object(p.api,'get',return_value=(fixtures,200)),patch.object(p.api,'extract',return_value={'oH':2.1,'oD':3.4,'oA':3.2}):
            p.sample({'rows':rows},['1'])
        self.assertEqual([r['cH'] for r in rows],[2.4,2.4,2.1,2.4])
        self.assertEqual(rows[2]['oH'],2.5)
        self.assertEqual(rows[2]['hist'][0][1:], [2.1,3.4,3.2])
    def test_merge(self):
        def feed(stamp,last,price):
            return dict(generated_at=stamp,rows=[dict(id='x',start='a',lastAt=last,cH=price)])
        self.assertEqual(p.merge(feed('1','1',3),feed('2','0',2))['rows'][0]['cH'],3)
if __name__=='__main__':
    unittest.main()
