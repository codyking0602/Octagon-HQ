select coalesce(json_agg(t order by id),'[]'::json) from (
select bucket_id,name,id,version,metadata->>'eTag' etag,(metadata->>'size')::bigint bytes
from storage.objects) t;
