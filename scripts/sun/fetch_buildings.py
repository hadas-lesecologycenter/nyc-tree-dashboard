import os, sys, json
import pyarrow.fs as pafs, pyarrow.dataset as ds, pyarrow.compute as pc
fs = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ["HTTPS_PROXY"], tls_ca_file_path="/root/.ccr/ca-bundle.crt")
path = "overturemaps-us-west-2/release/2026-11-18.0/theme=buildings/type=building/"
xmin,ymin,xmax,ymax = -74.0045,40.7065,-73.9675,40.7355
d = ds.dataset(path, filesystem=fs, format="parquet")
print(len(d.files), file=sys.stderr)
f = ((pc.field("bbox","xmin") < xmax) & (pc.field("bbox","xmax") > xmin) & (pc.field("bbox","ymin") < ymax) & (pc.field("bbox","ymax") > ymin))
t = d.to_table(filter=f, columns=["id","geometry","height","num_floors","roof_height","sources","bbox"])
import pyarrow.parquet as pq
pq.write_table(t, sys.argv[1])
print(t.num_rows, file=sys.stderr)
