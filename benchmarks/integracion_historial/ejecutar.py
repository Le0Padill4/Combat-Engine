"""Measure integrated history candidates, preserving prior runs."""
import argparse
import csv
import math
import os
from pathlib import Path
import platform
import statistics
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SIZES = (32, 128, 512, 2048)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True, help='new output directory')
    args = parser.parse_args()
    out = args.out.resolve()
    if out.exists():
        raise SystemExit('El directorio de salida ya existe; elija otro.')
    compiler = os.environ.get('CXX', 'clang++')
    with tempfile.TemporaryDirectory(prefix='combat-history-bench-') as tmp:
        binary = Path(tmp) / 'bench'
        cmd = [compiler, '-std=c++17', '-O2', '-DNDEBUG', '-Wall', '-Wextra', '-Werror',
               '-I', 'src/headers', '-I', 'src/combat', '-I', 'src/integracion',
               'benchmarks/integracion_historial/bench_historial.cpp',
               'src/personajes/personaje.cpp', 'src/combat/turno.cpp',
               'src/combat/combate.cpp', '-o', str(binary)]
        subprocess.run(cmd, cwd=ROOT, check=True)
        data = subprocess.run([str(binary)], cwd=ROOT, check=True, capture_output=True, text=True).stdout
    rows = list(csv.DictReader(data.splitlines()))
    if len(rows) != 48:
        raise RuntimeError(f'expected 48 observations, got {len(rows)}')
    groups = {}
    for row in rows:
        key = row['escenario'], row['n'], row['repeticion']
        groups.setdefault(key, []).append(row)
    if len(groups) != 24 or any(len(group) != 2 or len({r['checksum'] for r in group}) != 1
                                for group in groups.values()):
        raise RuntimeError('candidate checksum mismatch')
    medians = []
    for scenario in ('solo_lecturas', 'mitad_anulaciones'):
        for candidate in ('circular', 'lista'):
            for size in SIZES:
                values = [int(row['ns']) for row in rows if row['escenario'] == scenario
                          and row['candidato'] == candidate and int(row['n']) == size]
                if len(values) != 3:
                    raise RuntimeError('missing repetitions')
                medians.append((scenario, candidate, size, int(statistics.median(values))))
    out.mkdir(parents=True)
    (out / 'mediciones.csv').write_text(data, encoding='utf-8')
    with (out / 'medianas.csv').open('w', newline='', encoding='utf-8') as stream:
        writer = csv.writer(stream, lineterminator='\n')
        writer.writerow(('escenario', 'candidato', 'n', 'mediana_ns'))
        writer.writerows(medians)
    values = [row[3] / 1e6 for row in medians]
    low, high = min(values) / 1.5, max(values) * 1.5
    def y(value):
        return 320 - 270 * math.log(value / low) / math.log(high / low)
    xs = (120, 290, 460, 630)
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="760" height="420">',
             '<rect width="100%" height="100%" fill="white"/>',
             '<text x="90" y="25" font-family="sans-serif">Historial integrado: mediana del lote, ms (escala log)</text>',
             '<path d="M 90 50 V 320 H 650" fill="none" stroke="black"/>']
    for size, x in zip(SIZES, xs):
        parts.append(f'<text x="{x}" y="340" text-anchor="middle" font-family="sans-serif">{size}</text>')
    colors = {'solo_lecturas': '#2364aa', 'mitad_anulaciones': '#cb4b35'}
    for scenario in colors:
        for candidate in ('circular', 'lista'):
            series = {n: value / 1e6 for s, c, n, value in medians if s == scenario and c == candidate}
            points = ' '.join(f'{x},{y(series[size]):.1f}' for x, size in zip(xs, SIZES))
            dash = ' stroke-dasharray="6,4"' if candidate == 'lista' else ''
            parts.append(f'<polyline points="{points}" fill="none" stroke="{colors[scenario]}" stroke-width="2"{dash}/>')
    parts.extend([f'<text x="5" y="55" font-family="sans-serif">{high:.2f} ms</text>',
                  f'<text x="5" y="320" font-family="sans-serif">{low:.2f} ms</text>',
                  '<text x="90" y="370" font-family="sans-serif" fill="#2364aa">Azul: lecturas</text>',
                  '<text x="330" y="370" font-family="sans-serif" fill="#cb4b35">Rojo: mitad anulaciones</text>',
                  '<text x="90" y="395" font-family="sans-serif">Continuo: circular; discontinuo: lista</text>',
                  '</svg>'])
    (out / 'historial.svg').write_text('\n'.join(parts), encoding='utf-8')
    version = subprocess.run([compiler, '--version'], check=True, capture_output=True, text=True).stdout.splitlines()[0]
    (out / 'entorno.txt').write_text(
        f'Runtime: {platform.platform()}\nPython: {platform.python_version()}\n'
        f'Compilador: {version}\nCompilacion: C++17, -O2 -DNDEBUG\nRepeticiones: 3\n', encoding='utf-8')
    print(f'{len(rows)} mediciones, {len(groups)} pares de checksum, gráfico SVG: {out}')


if __name__ == '__main__':
    main()
