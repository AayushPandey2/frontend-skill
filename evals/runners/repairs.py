"""Two isolated diagnostic demonstrations. Never overwrite a trial or include these in votes."""
import argparse
from pathlib import Path
import tarfile

ROOT = Path(__file__).resolve().parents[1]
cases = [
    ('baselines', 'D01-old', ' aria-label="Reserve" aria-haspopup="dialog"', ' aria-haspopup="dialog"'),
    ('reports', 'V02-F', 'min-height: 540px; aspect-ratio: 1.15;', 'min-height: 540px; width: 100%; aspect-ratio: 1.15;')
]

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    for suite, name, before, after in cases:
        with tarfile.open(ROOT/suite/'sites'/(name+'.tar.gz')) as tar:
            source = tar.extractfile(name+'/index.html').read().decode()
        assert source.count(before)==1
        folder=args.out/(name.split('-')[0]+'-repair')
        folder.mkdir(parents=True)
        (folder/'index.html').write_text(source.replace(before, after))
