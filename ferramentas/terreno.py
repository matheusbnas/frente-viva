"""Compila terreno.c para WebAssembly e embute o resultado em public/terreno.js.

Uso:  pip install ziglang  &&  python ferramentas/terreno.py
O Zig traz o clang junto, então não é preciso instalar mais nada.
"""
import base64, pathlib, subprocess, sys, tempfile

raiz = pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory() as t:
    sai = pathlib.Path(t) / 'terreno.wasm'
    subprocess.run([sys.executable, '-m', 'ziglang', 'cc', '-target', 'wasm32-freestanding', '-O3', '-msimd128', '-Wall', '-nostdlib',
                    '-Wl,--no-entry', '-Wl,--strip-all', '-Wl,--initial-memory=50331648', '-o', str(sai), str(raiz / 'ferramentas' / 'terreno.c')], check=True)
    b = sai.read_bytes()
(raiz / 'public' / 'terreno.js').write_text('// Gerado por ferramentas/terreno.py a partir de ferramentas/terreno.c. Não edite.\nglobalThis.FVW="' + base64.b64encode(b).decode() + '";\n', encoding='utf8')
print(len(b), 'bytes')
