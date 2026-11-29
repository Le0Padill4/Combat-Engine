"""Exercise I1's real catalog against the pinned I2/I3 integrated proposal."""
import argparse,hashlib,io,json,os,shutil,subprocess,sys,tarfile,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
PIN='9ea9a7f69b4666c28fefc9d8a795144a84d47190'
FILES=('src/headers/i1/catalogo_juego.h','tests/i1_catalogo/integracion_derivados.cpp')
def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--cxx',required=True);args=ap.parse_args()
    build=ROOT/'build/i1-catalogo-integrado';build.mkdir(parents=True,exist_ok=True)
    run=Path(tempfile.mkdtemp(prefix='run-',dir=build))
    data=subprocess.check_output(['git','-C',str(ROOT),'archive',PIN])
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:archive.extractall(run,filter='data')
    for filename in FILES:
        path=run/filename;path.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/filename,path)
    env=dict(os.environ);env['PATH']=str(Path(args.cxx).resolve().parent)+os.pathsep+env.get('PATH','')
    exe=run/('catalogo_integrado.exe' if os.name=='nt' else 'catalogo_integrado')
    sources=['tests/i1_catalogo/integracion_derivados.cpp','src/combat/combate.cpp','src/combat/turno.cpp',
             'src/personajes/personaje.cpp','src/personajes/Sexitar.cpp','src/personajes/Francois.cpp',
             'src/personajes/leo1.cpp','src/personajes/leo2.cpp']
    commands=[[args.cxx,'-std=c++17','-O2','-Wall','-Wextra','-Wpedantic','-Werror','-Isrc/headers',
               '-Isrc/combat','-Isrc/integracion',*sources,'-o',str(exe)],[str(exe)]]
    results=[]
    for i,cmd in enumerate(commands):
        p=subprocess.run(cmd,cwd=run,env=env,capture_output=True,text=True,encoding='utf-8',errors='replace')
        (run/f'command-{i}.txt').write_text(p.stdout+p.stderr,encoding='utf-8')
        results.append({'command':cmd,'returncode':p.returncode});print(p.stdout+p.stderr,flush=True)
        if p.returncode:raise RuntimeError('Failed; see '+str(run))
    (run/'evidence.json').write_text(json.dumps({'pin':PIN,'commands':results,'sha256':{
        f:hashlib.sha256((run/f).read_bytes()).hexdigest() for f in FILES}},indent=2)+'\n')
    print('Evidence:',run)
if __name__=='__main__':main()
