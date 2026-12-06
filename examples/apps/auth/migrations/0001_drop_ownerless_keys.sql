-- Custom SQL migration file, put your code below! --
-- A key is owned by a user from 0002 on; the keys before it have no owner to take, so they go.
DELETE FROM "api_keys";
