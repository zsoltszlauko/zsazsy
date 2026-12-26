-- Zsazsy sample salons for testing (Frisco, McKinney, Plano).
-- Run after 01_schema.sql. Remove them later with:  delete from salons where is_sample;

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Bloom Nail Studio','nails','Frisco','5th St & Main St, Frisco, TX',33.14453,-96.80400,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Gel manicure',45,4500),('Classic pedicure',50,5000),('Gel mani + pedi',90,9000),('Acrylic full set',75,6000)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Velvet Nail Bar','nails','McKinney','Eldorado Pkwy, McKinney, TX',33.14242,-96.67920,3,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','19:00'),(2,'09:00','19:00'),(3,'09:00','19:00'),(4,'09:00','19:00'),(5,'09:00','19:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Gel manicure',45,5500),('Classic pedicure',50,4500),('Gel mani + pedi',90,9000),('Acrylic full set',75,5500)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Polished Plano','nails','Plano','Legacy Dr & Preston Rd, Plano, TX',33.05172,-96.75600,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Gel manicure',45,5000),('Classic pedicure',50,4000),('Gel mani + pedi',90,9000),('Acrylic full set',75,6000)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Lumière Hair Studio','hair','Frisco','Stonebrook Pkwy, Frisco, TX',33.12133,-96.82480,3,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (0,'11:00','17:00'),(1,'09:00','21:00'),(2,'09:00','21:00'),(3,'09:00','21:00'),(4,'09:00','21:00'),(5,'09:00','21:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Women’s cut & style',60,7000),('Blowout',40,5500),('Root color',90,10500),('Balayage',180,21500)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Mane Street Salon','hair','McKinney','Downtown Square, McKinney, TX',33.19516,-96.65520,4,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (0,'11:00','17:00'),(1,'09:00','21:00'),(2,'09:00','21:00'),(3,'09:00','21:00'),(4,'09:00','21:00'),(5,'09:00','21:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Women’s cut & style',60,6500),('Blowout',40,4500),('Root color',90,9500),('Balayage',180,22000)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Golden Hour Salon','hair','Plano','Park Blvd, Plano, TX',33.02641,-96.70480,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (0,'11:00','17:00'),(1,'09:00','19:00'),(2,'09:00','19:00'),(3,'09:00','19:00'),(4,'09:00','19:00'),(5,'09:00','19:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Women’s cut & style',60,6000),('Blowout',40,4000),('Root color',90,9500),('Balayage',180,22000)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Sharp & Co. Barbers','barber','Frisco','Legacy Dr, Frisco, TX',33.16773,-96.77680,3,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (0,'11:00','16:00'),(1,'09:00','21:00'),(2,'09:00','21:00'),(3,'09:00','21:00'),(4,'09:00','21:00'),(5,'09:00','21:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Men’s cut',30,3200),('Skin fade',45,3500),('Beard trim',20,2000),('Kids cut',25,2300)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Tollway Barber Club','barber','Frisco','Warren Pkwy, Frisco, TX',33.10867,-96.79440,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (0,'11:00','16:00'),(1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Men’s cut',30,3700),('Skin fade',45,4500),('Beard trim',20,1600),('Kids cut',25,2500)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Main Line Barbershop','barber','McKinney','Virginia Pkwy, McKinney, TX',33.16773,-96.66480,3,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (0,'11:00','16:00'),(1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Men’s cut',30,2700),('Skin fade',45,3500),('Beard trim',20,1800),('Kids cut',25,2300)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('The Glow Room','skin','Frisco','Main St & Coit Rd, Frisco, TX',33.14453,-96.75760,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','21:00'),(2,'09:00','21:00'),(3,'09:00','21:00'),(4,'09:00','21:00'),(5,'09:00','21:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Signature facial',60,9500),('Hydrafacial',45,15500),('Brow wax',15,2000),('Chemical peel',45,12500)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Purely Skin Studio','skin','McKinney','Stacy Rd, McKinney, TX',33.12133,-96.69200,1,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Signature facial',60,10500),('Hydrafacial',45,15000),('Brow wax',15,1600),('Chemical peel',45,13000)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Fresh Face Plano','skin','Plano','W 15th St, Plano, TX',33.06437,-96.72720,1,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Signature facial',60,9500),('Hydrafacial',45,14500),('Brow wax',15,2000),('Chemical peel',45,13000)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Lash Lab Frisco','lash','Frisco','Lebanon Rd, Frisco, TX',33.18039,-96.81520,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','19:00'),(2,'09:00','19:00'),(3,'09:00','19:00'),(4,'09:00','19:00'),(5,'09:00','19:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Lash lift',60,8500),('Classic lash set',120,17000),('Brow lamination',45,8000),('Lash fill',60,8500)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Brow Haus','lash','McKinney','Hardin Blvd, McKinney, TX',33.16984,-96.70480,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','19:00'),(2,'09:00','19:00'),(3,'09:00','19:00'),(4,'09:00','19:00'),(5,'09:00','19:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Lash lift',60,8500),('Classic lash set',120,17000),('Brow lamination',45,7000),('Lash fill',60,7500)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Flutter Lash & Brow','lash','Plano','Spring Creek Pkwy, Plano, TX',33.04750,-96.67920,1,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Lash lift',60,8000),('Classic lash set',120,16500),('Brow lamination',45,7500),('Lash fill',60,7000)) as v(n,m,p);

with s as (insert into salons (name,category,city,address,lat,lng,chairs,approved,is_sample) values ('Kings Barber Plano','barber','Plano','Parker Rd, Plano, TX',33.01375,-96.74000,2,true,true) returning id),
  h as (insert into salon_hours (salon_id,weekday,opens,closes) select s.id, v.d, v.o::time, v.c::time from s, (values (0,'11:00','16:00'),(1,'09:00','20:00'),(2,'09:00','20:00'),(3,'09:00','20:00'),(4,'09:00','20:00'),(5,'09:00','20:00'),(6,'09:00','18:00')) as v(d,o,c))
insert into services (salon_id,name,duration_min,price_cents) select s.id, v.n, v.m, v.p from s, (values ('Men’s cut',30,2700),('Skin fade',45,4500),('Beard trim',20,1800),('Kids cut',25,2500)) as v(n,m,p);
