"""Download the open geographic sources for Kafouri into tools/raw/ (not committed).

pip install pyarrow rasterio pyproj shapely numpy pillow
  Overture Maps 2026-12-16.0 (ODbL / CDLA-Permissive-2.0): roads, buildings, places, land use
  Google Open Buildings 2.5D Temporal, June 2020 (CC BY 4.0): building heights
  Copernicus Sentinel-2 L2A, 2020: ground colour and vegetation
"""
import concurrent.futures as cf, json, os, urllib.request
from pathlib import Path
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as pafs, pyarrow.parquet as pq
import rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds

RAW = Path(__file__).parent / 'raw'; RAW.mkdir(exist_ok=True)
CITY = (32.50, 15.58, 32.62, 15.70)      # Overture extract
AREA = (32.548, 15.612, 32.588, 15.645)  # rasters
THEMES = dict(place='theme=places/type=place', segment='theme=transportation/type=segment', building='theme=buildings/type=building',
              land_use='theme=base/type=land_use', water='theme=base/type=water')

def overture(item):
    name, path = item
    f = pafs.S3FileSystem(anonymous=True, region='us-west-2')
    d = ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/{path}/', filesystem=f, format='parquet')
    b = lambda k: pc.field('bbox', k)
    t = d.to_table(filter=(b('xmin') < CITY[2]) & (b('xmax') > CITY[0]) & (b('ymin') < CITY[3]) & (b('ymax') > CITY[1]))
    pq.write_table(t, RAW / f'{name}.parquet'); return name, t.num_rows

def crop(url, out):
    with rasterio.open(url) as s:
        w = from_bounds(*transform_bounds('EPSG:4326', s.crs, *AREA), s.transform).round_offsets().round_lengths()
        a = s.read(window=w, boundless=True, fill_value=0)
        p = dict(driver='GTiff', count=a.shape[0], dtype=a.dtype, width=a.shape[2], height=a.shape[1], crs=s.crs, transform=s.window_transform(w), compress='deflate')
        with rasterio.open(RAW / out, 'w', **p) as o: o.write(a)
    return out

def main():
    os.environ['GDAL_DISABLE_READDIR_ON_OPEN'] = 'EMPTY_DIR'
    ob = 'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/168ec_2020_06_30/'
    s2 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/36/P/VC/2020/'
    jobs = [(ob + t, 'h_' + t) for t in ('tile__33J2tildCw.tif', 'tile_qaSCRP2jdks.tif')]
    for scene in ('1/S2A_36PVC_20200103_0', '2/S2A_36PVC_20200202_0', '11/S2A_36PVC_20201108_0'):
        for band in ('TCI', 'B04', 'B08'):
            jobs.append((f'{s2}{scene}_L2A/{band}.tif', f's2_{band}_{scene.split("_")[2]}.tif'))
    with cf.ThreadPoolExecutor(4) as x:
        for r in x.map(overture, THEMES.items()): print(r)
        for r in x.map(lambda j: crop(*j), jobs): print(r)

if __name__ == '__main__': main()
