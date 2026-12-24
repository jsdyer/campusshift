"""Refresh Campus Shift from two official source files, keeping source editions immutable."""
import csv, datetime, hashlib, io, json, re, subprocess, sys, tempfile, unicodedata, zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web/data"
CFG = json.loads((ROOT / "config.json").read_text())
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
LEVEL = 'Total, International Standard Classification of Education (ISCED)'
STATUS = ['Total, status of student in Canada','Canadian students','International students','Not reported, status of student in Canada']
def check(valid, why):
    if not valid:
        raise ValueError(why)

def compact(obj):
    return (json.dumps(obj,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()

def digest(data):
    return hashlib.sha256(data).hexdigest()

def normal(s):
    return ''.join(x for x in unicodedata.normalize('NFKD',s.casefold()) if x.isalnum())

def enrolments(rows, geo):
    places, periods, seen = {}, set(), set()
    for r in rows:
        check(len(r)==20 and r[3:7]==[LEVEL,'Total, institution type','Total, registration status','Total, instructional program'] and r[8:10]==['Total, gender','Number'] and r[11]=='units','unexpected StatCan dimensions')
        year = int(r[0][:4])
        check(r[0]==f'{year}/{year+1}','unexpected academic year')
        periods.add(year)
        col = STATUS.index(r[7])
        key = r[14].split('.')[0]
        check(r[14]==f'{key}.1.1.1.1.{col+1}.1' and r[1]==geo[key][1], 'StatCan geography or dimension mismatch')
        coord = (key, year, col)
        check(coord not in seen, 'duplicate enrolment')
        seen.add(coord)
        par = geo[key][4]
        province = geo[par][1] if par not in ('','1') else r[1]
        name = r[1].removesuffix(', '+province)
        place = places.setdefault(key,dict(name=name,region=province,aggregate=par in ('','1'),notes=geo[key][6],values={},flags={}))
        values=place['values'].setdefault(str(year),[None]*4)
        if r[16]:
            place['flags'][str(year)] = r[16]
        if r[15]:
            values[col] = int(r[15])
            check(values[col]>=0, 'negative enrolment')
        else:
            check(r[16] in ('..','...','x','F'),'missing value without status')
    for place in places.values():
        for year, vals in place['values'].items():
            if all(v is not None for v in vals):
                check(abs(vals[0]-sum(vals[1:]))<=9,'enrolment categories inconsistent')
    check(sorted(periods)==list(range(min(periods),max(periods)+1)), 'enrolment year gap')
    return dict(places=places, years=sorted(periods), cells=len(seen))

def statcan(path):
    with zipfile.ZipFile(path) as z:
        geo={r[3]:r for r in csv.reader(io.StringIO(z.read('37100232_MetaData.csv').decode('utf-8-sig'))) if len(r)==8 and r[0]=='1'}
        with z.open('37100232.csv') as src:
            check(next(csv.reader([src.readline().decode('utf-8-sig')]))[14:17]==['COORDINATE','VALUE','STATUS'],'StatCan schema changed')
            # Filter only unambiguous fixed fields before parsing the 2 GB file.
            key=b'"Total, institution type","Total, registration status","Total, instructional program",'
            rows=(line.decode('utf-8') for line in src if key in line and b'"Total, gender"' in line and LEVEL.encode() in line)
            result=enrolments(csv.reader(rows),geo)
        check(len(result['places'])==len(geo), 'StatCan geography coverage dropped')
        check(result['cells']>=12000 and len(result['years'])>=16, 'StatCan series incomplete')
        for year in result['years']:
            check(all(x is not None and x>0 for x in result['places']['1']['values'][str(year)][:3]),'incomplete national table')
        return result

def worksheet(path):
    # IRCC publishes inline strings, with a number of intentionally blank cells.
    ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    with zipfile.ZipFile(path) as z, z.open('xl/worksheets/sheet1.xml') as sheet:
        for _,elem in ET.iterparse(sheet):
            if elem.tag!=ns+'row':continue
            values=[]
            for c in elem:
                name=re.match('[A-Z]+',c.get('r'))[0]
                col=0
                for ch in name:col=col*26+ord(ch)-64
                check(len(values)<col<=400,'IRCC column sequence')
                values.extend(['']*(col-len(values)-1))
                check(c.get('t') in ('inlineStr','str','n',None),'IRCC workbook type changed')
                values.append(''.join(c.itertext()).strip())
            elem.clear()
            yield values

def permits(rows):
    title=next(rows)[0]
    check('Study Permit Holders' in title, 'IRCC heading changed')
    end=datetime.datetime.strptime(title.rsplit(' - ',1)[-1],'%B %Y').date()
    labels, totals, headings=next(rows),next(rows),next(rows)
    years, months, indices=[],[],[]
    for j,label in enumerate(totals):
        if re.fullmatch(r'\d{4} Total',label):
            years.append(int(label[:4]))
            indices.append(j)
    for j,month in enumerate(headings):
        if month in MONTHS:months.append(j)
    check(years==list(range(years[0],end.year+1)) and len(years)>=10,'incomplete IRCC totals')
    check(len(months)==12*(len(years)-1)+end.month and [headings[x] for x in months]==[MONTHS[i%12] for i in range(len(months))], 'IRCC month gap')
    check([int(labels[j]) for j in months[::12]]==years,'IRCC year columns moved')
    result, students, schools = [],[],[]
    seen=set()
    def read(row):
        out=[]
        for j in indices+months:
            x=row[j]
            if x=='--':out.append(None)
            else:
                number=int(x.replace(',',''))
                check(number>=0, 'negative permit count')
                out.append(number)
        return out
    for i,row in enumerate(rows,5):
        if len(row)<3:continue
        region,kind,name=row[:3]
        if region=='Total':
            check(not students and not schools,'incomplete permit grouping')
            result.append(dict(name='Canada',region='Canada',kind='Total',row=i,values=read(row)))
            break
        if name:students.append((name,i,read(row)))
        elif kind:
            check(students,'IRCC type has no institutions')
            schools.extend((n,kind,rownum,vals) for n,rownum,vals in students)
            students=[]
        elif region.endswith(' Total'):
            region=region[:-6]
            check(schools and not students, 'IRCC geography missing records')
            for n,t,rownum,vals in schools+[(region,'Total',i,read(row))]:
                ident=(region,t,n)
                check(ident not in seen,'duplicate institution and type')
                seen.add(ident)
                result.append(dict(name=n,region=region,kind=t,row=rownum,values=vals))
            schools=[]
        else:raise ValueError('IRCC unexpected row')
    else:raise ValueError('No IRCC total')
    # Finish parsing to force XML and ZIP checksum validation.
    for _ in rows: pass
    return dict(through=end.strftime('%Y-%m'),years=years,items=result)

def match(s,p,config):
    lookup=defaultdict(list)
    for i,x in enumerate(p['items']):lookup[(x['region'],normal(x['name']))].append(i)
    for key,x in s['places'].items():
        search=config['aliases'].get(key,x['name'])
        matches=lookup[x['region'],normal(search)]
        if len(matches)==1:x['permit']=matches[0]

def publish(s,p,raw,now,folder=DATA,config=CFG,permit_check=None):
    match(s,p,config)
    count=sum(not x['aggregate'] for x in s['places'].values())
    dlis=sum(x['kind']!='Total' for x in p['items'])
    check(count>=config['minimum_institutions'] and dlis>=config['minimum_designated_rows'], 'insufficient source coverage')
    check(all(k in s['places'] for k in config['presets']), 'check preset ids')
    data=dict(enrolment=s,permits=p,presets=config['presets'])
    path=folder/'edition.json'
    if path.exists():
        old=json.loads(path.read_bytes())
        check(p['through']>=old['permits']['through'] and max(s['years'])>=max(old['enrolment']['years']), 'source period regressed')
        check(s['cells']>=old['enrolment']['cells']*.98 and len(p['items'])>=len(old['permits']['items'])*.98,'source series count dropped')
        check(set(old['enrolment']['places'])<=set(s['places']), 'institution removed, review manually')
    history=folder/'history'
    history.mkdir(parents=True,exist_ok=True)
    log=history/'index.json'
    items=json.loads(log.read_bytes()) if log.exists() else []
    blob=compact(data)
    stamp=dict(checked_at=now,institutions=count,permit_rows=dlis,academic_year=max(s['years']),permits_through=p['through'],sha256=digest(blob),source_sha256=raw)
    stamp.update(statcan_checked_at=now,ircc_checked_at=permit_check or now,ircc_cached=permit_check is not None)
    # Never attribute a new check time to stored IRCC figures.
    if permit_check:
        stamp['checked_at']=min(permit_check,now)
    if not items or items[-1]['sha256']!=stamp['sha256']:
        # Preserve even the first edition as an immutable copy.
        filename=stamp['sha256']+'.json'
        archive=history/filename
        if archive.exists():check(archive.read_bytes()==blob,'invalid archived edition')
        else:archive.write_bytes(blob)
        items.append(dict(stamp,file=filename,checked_at=now))
    def replace(file,payload):
        pending=file.with_suffix('.pending')
        pending.write_bytes(payload)
        pending.replace(file)
    replace(log,compact(items))
    replace(path,blob)
    replace(folder/'status.json',compact(stamp))
    print(json.dumps(stamp))

def main():
    with tempfile.TemporaryDirectory() as td:
        raw={}
        def download(key):
            f=Path(td)/key
            subprocess.run(['curl','--fail','--silent','--show-error','--location','--proto','=https','--retry','2','--connect-timeout','15','--max-time','360','-o',str(f),CFG[key]],check=True)
            raw[key]=digest(f.read_bytes())
            return f
        enrolment=statcan(download('statcan'))
        cached=None
        try:
            xlsx=download('ircc')
        except subprocess.CalledProcessError as err:
            if err.returncode not in (6,7,28,56):raise
            status=json.loads((DATA/'status.json').read_bytes())
            edition=(DATA/'edition.json').read_bytes()
            check(digest(edition)==status['sha256'],'Invalid cached edition')
            data=json.loads(edition)['permits']
            cached=status.get('ircc_checked_at',status['checked_at'])
            raw['ircc']=status['source_sha256']['ircc']
            print('::warning::IRCC connection failed. Keeping validated permit data checked '+cached)
        else:
            data=permits(worksheet(xlsx))
        publish(enrolment,data,raw,datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),permit_check=cached)
if __name__=='__main__':
    main()
