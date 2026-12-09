-- Enroll the existing claimed HQ members in the one-time CROWNS arrival.
-- Public access remains independently controlled by crowns_release.
-- Separate receipts keep dismissal and first visit persistent across devices.
insert into private.member_app_notice_receipts (profile_id, notice_key)
select profile.id, notice.key
from public.profiles profile
join private.profile_pin_credentials credential on credential.profile_id = profile.id
cross join (values ('crowns-launch-2026'), ('crowns-visited-2026')) notice(key)
on conflict (profile_id, notice_key) do nothing;
