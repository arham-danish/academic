-- Allow the public site to read the office hours setting
drop policy if exists pub_set on settings;
create policy pub_set on settings for select to anon, authenticated using (key in ('whatsapp','email','phone','address','hours'));
