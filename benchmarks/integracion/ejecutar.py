"""Compile and reproduce integrated benchmark results using Python stdlib."""
import csv
import math
import os
from pathlib import Path
import platform
import statistics
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent / 'resultados'
SIZES = (32, 128, 512, 2048)


def graph(operation, rows):
    width, height, left, top, bottom = 760, 400, 95, 40, 320
    values = [r['mediana_ns'] / 1_000_000 for r in rows]
    low, high = min(values) / 1.5, max(values) * 1.5
    def y(v):
        return bottom - (math.log(v / low) / math.log(high / low)) * (bottom - top)
    colors = {'pocas_consultas': '#2364aa', 'muchas_consultas': '#cb4b35'}
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
             '<rect width="100%" height="100%" fill="white"/>',
             f'<text x="95" y="22" font-family="sans-serif" font-size="16">{operation}: lote integrado, mediana en ms (eje log)</text>',
             f'<path d="M {left} {top} V {bottom} H 650" fill="none" stroke="black"/>']
    for n, x in zip(SIZES, (120, 290, 460, 630)):
        parts.append(f'<text x="{x}" y="345" text-anchor="middle" font-family="sans-serif" font-size="12">{n}</text>')
    for scenario in ('pocas_consultas', 'muchas_consultas'):
        candidates = sorted({r['candidato'] for r in rows})
        for i, candidate in enumerate(candidates):
            series = {r['n']: r['mediana_ns'] / 1_000_000 for r in rows if r['escenario'] == scenario and r['candidato'] == candidate}
            points = ' '.join(f'{x},{y(series[n]):.1f}' for n, x in zip(SIZES, (120, 290, 460, 630)))
            dash = ' stroke-dasharray="6,4"' if i else ''
            parts.append(f'<polyline points="{points}" fill="none" stroke="{colors[scenario]}" stroke-width="2"{dash}/>')
            label = f'{scenario}: {candidate}'
            yy = 360 + (0 if scenario == 'pocas_consultas' else 20)
            xx = 100 + i * 300
            parts.append(f'<text x="{xx}" y="{yy}" font-family="sans-serif" font-size="11" fill="{colors[scenario]}">{label}{" (discontinua)" if i else ""}</text>')
    parts.append(f'<text x="4" y="{top+5}" font-family="sans-serif" font-size="11">{high:.3f} ms</text>')
    parts.append(f'<text x="4" y="{bottom}" font-family="sans-serif" font-size="11">{low:.3f} ms</text>')
    parts.append('</svg>')
    (OUT / f'{operation}.svg').write_text('\n'.join(parts), encoding='utf-8')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    compiler = os.environ.get('CXX', 'clang++')
    with tempfile.TemporaryDirectory(prefix='combat-bench-') as temp:
        binary = Path(temp) / 'bench'
        cmd = [compiler, '-std=c++17', '-O2', '-DNDEBUG', '-Wall', '-Wextra', '-Werror',
               '-I', 'src/headers', '-I', 'src/combat', '-I', 'src/integracion',
               'benchmarks/integracion/bench_motor.cpp', 'src/personajes/personaje.cpp',
               'src/combat/turno.cpp', 'src/combat/combate.cpp', '-o', str(binary)]
        subprocess.run(cmd, cwd=ROOT, check=True)
        output = subprocess.run([str(binary)], cwd=ROOT, check=True, capture_output=True, text=True).stdout
    rows = list(csv.DictReader(output.splitlines()))
    assert len(rows) == 96
    groups = {}
    for row in rows:
        key = (row['operacion'], row['escenario'], int(row['n']), int(row['repeticion']))
        groups.setdefault(key, []).append(row)
    assert len(groups) == 48
    for group in groups.values():
        assert len(group) == 2 and len({r['checksum'] for r in group}) == 1
    (OUT / 'mediciones.csv').write_text(output, encoding='utf-8')
    medians = []
    for operation in ('buscar', 'ranking'):
        for scenario in ('pocas_consultas', 'muchas_consultas'):
            for candidate in sorted({r['candidato'] for r in rows if r['operacion'] == operation}):
                for n in SIZES:
                    sample = [int(r['ns']) for r in rows if r['operacion'] == operation and r['escenario'] == scenario and r['candidato'] == candidate and int(r['n']) == n]
                    assert len(sample) == 3
                    medians.append(dict(operacion=operation, escenario=scenario, candidato=candidate, n=n, mediana_ns=int(statistics.median(sample))))
        graph(operation, [r for r in medians if r['operacion'] == operation])
    with (OUT / 'medianas.csv').open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=['operacion', 'escenario', 'candidato', 'n', 'mediana_ns'], lineterminator='\n')
        writer.writeheader(); writer.writerows(medians)
    version = subprocess.run([compiler, '--version'], check=True, capture_output=True, text=True).stdout.splitlines()[0]
    (OUT / 'entorno.txt').write_text(f'Runtime: {platform.platform()}\nPython: {platform.python_version()}\nCompilador: {version}\nCompilacion: C++17, -O2 -DNDEBUG\nRepeticiones: 3\n', encoding='utf-8')
    print(f'{len(rows)} mediciones, {len(groups)} comparaciones de checksum, 2 graficos SVG: {OUT}')


if __name__ == '__main__':
    main()
