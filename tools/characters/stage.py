"""Remembers slow steps. The result of a step is kept under a name made from everything that went into it, so it is only
worked out again when something it depends on has changed: numbers, points, or the program text itself."""
import hashlib
import os
import pickle

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '.cache', 'stage')


def digest(*things, files=()):
    """A short name for any mix of numbers, arrays, dictionaries and source files."""
    h = hashlib.sha1()

    def eat(x):
        if isinstance(x, np.ndarray):
            h.update(np.round(np.asarray(x, float), 5).tobytes())
        elif isinstance(x, dict):
            for k in sorted(x, key=str):
                h.update(str(k).encode())
                eat(x[k])
        elif isinstance(x, (list, tuple)):
            h.update(b'[')
            for y in x:
                eat(y)
            h.update(b']')
        elif callable(x):
            h.update(getattr(x, 'label', x.__name__).encode())
        else:
            h.update(repr(x).encode())

    eat(things)
    for f in files:
        with open(os.path.join(HERE, f), 'rb') as g:
            h.update(g.read())
    return h.hexdigest()[:20]


def kept(folder, key, make):
    """What `make` returned the last time it was asked with this key."""
    path = os.path.join(CACHE, folder, key + '.pkl')
    if os.path.exists(path):
        with open(path, 'rb') as f:
            return pickle.load(f)
    out = make()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.new', 'wb') as f:
        pickle.dump(out, f, protocol=pickle.HIGHEST_PROTOCOL)
    os.replace(path + '.new', path)
    return out
