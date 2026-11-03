import sys, json, random, datetime
sys.path.insert(0, '.')
import app as A
random.seed(7)
cases=[]
for i in range(300):
    d=datetime.date(1950,1,1)+datetime.timedelta(days=random.randint(0,25550))
    if d.year>2049: continue
    t=f"{random.randint(0,23):02d}:{random.randint(0,59):02d}"
    cases.append((d.isoformat(),t))
# edge cases: ipchun, jeolgi days, 23h
cases += [('1997-09-14','13:49'),('1984-02-04','23:30'),('1984-02-05','00:10'),('2000-01-01','12:00'),('1990-06-15','23:40'),('1988-07-01','10:00'),('1955-03-01','09:00')]
out=[]
for d,t in cases:
    r=A.chart(A.ChartInput(birth_date=d,birth_time=t,region='서울특별시'))
    out.append({'date':d,'time':t,'pillars':[p['hanja'] for p in r['saju']['pillars']],
      'bodies':{b['name']:b['longitude'] for b in r['astrology']['bodies']},
      'asc':r['astrology']['rising_longitude'],'mc':r['astrology']['mc_longitude'],
      'cusps':[c['longitude'] for c in r['astrology']['house_cusps']]})
json.dump(out,open('/tmp/reg/old.json','w'),ensure_ascii=False)
print(len(out))
