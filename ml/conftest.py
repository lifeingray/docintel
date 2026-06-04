import os
import sys

# Make the ml/ modules importable from tests (import classifier, ingest, api, train.*).
sys.path.insert(0, os.path.dirname(__file__))
