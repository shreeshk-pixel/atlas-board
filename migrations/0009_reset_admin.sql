-- Reset the admin password and sign it out. Cadet accounts and invite codes stay.
do $$
declare
  admin_id text;
  name_taken boolean;
begin
  select user_id into admin_id from profiles where role = 'admin' limit 1;
  if admin_id is null then
    return;
  end if;

  select exists(
    select 1 from profiles where username = 'atlas admin' and user_id <> admin_id
  ) into name_taken;

  if not name_taken then
    update profiles
    set username = 'atlas admin', display_name = 'Atlas Admin'
    where user_id = admin_id;

    update "user"
    set name = 'Atlas Admin',
        email = 'yxrsyxmgywrtaw4@cadet.atlas.app'
    where id = admin_id;
  end if;

  update account
  set password = 'fce5ed88ab82512b524cac7f5d99b0d7:c98d6132d962652e9c98ab7d5d896b0201885fad2597c50935a9a35f6fb21ffdfce220f46c15bd8162775537df5875d2922ab224c265baf855eb740c5256edc2',
      "updatedAt" = now()
  where "userId" = admin_id and password is not null;

  delete from session where "userId" = admin_id;
end $$;
