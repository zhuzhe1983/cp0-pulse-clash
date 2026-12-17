#!/usr/bin/env python3
"""Copy precisely the headers and compilation units used by the SX1262 driver."""
from pathlib import Path
import subprocess
import shutil
import os
here=Path(__file__).resolve().parents[1]
root=(here/'build/refs/RadioLib/src').resolve()
assert subprocess.check_output(['git','-C',root,'rev-parse','HEAD'],text=True).strip()=='187ef24791c3d844939b2be13a68bd890bd04e4c'
units=['Hal.cpp','Module.cpp','utils/CRC.cpp','utils/ConvCode.cpp','utils/Utils.cpp','protocols/PhysicalLayer/PhysicalLayer.cpp']
units += ['modules/SX126x/'+s+'.cpp' for s in ['SX1262','SX126x','SX126x_commands','SX126x_config','SX126x_LR_FHSS']]
dep=subprocess.check_output([os.getenv('CXX','c++'),'-std=c++17','-I.','-MM',*units],cwd=root,text=True)
paths={str((root/p).resolve().relative_to(root)) for p in dep.replace('\\\n',' ').split() if not p.endswith(":") and not p.startswith("/")}
for name in paths:
    dest=here/'vendor/radiolib'/name
    dest.parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(root/name,dest)
subprocess.run(['patch','-s','vendor/radiolib/Module.cpp','packaging/radiolib-widths.patch'],cwd=here,check=True)
print('RadioLib SX1262',len(paths),'files')
