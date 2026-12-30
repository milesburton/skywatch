import type { Bounds, Scenario, Sensor } from '../sim/model.ts';
import { AIS_RANGE_KM } from '../sim/radar.ts';
import { CIVIL_RADARS, hasRealRadarNear } from './civil.ts';
import { FIXED_SENSORS } from './sensors.ts';

/**
 * Europe-wide sensors, from the Atlantic to the Urals. Civil air traffic radars are real (civil.ts);
 * every site listed in this file is notional: placed roughly where such a sensor plausibly sits, for
 * illustration. Ranges are round public figures. See the "Sensors and sources" page of the docs.
 */

/** [id, place, longitude, latitude, site height in metres] */
type Site = readonly [id: string, place: string, lon: number, lat: number, altM: number];

const NOTIONAL = 'Notional site, placed for illustration';

const AIR_RANGE_KM = 400;
const EARLY_WARNING_RANGE_KM = 4800;
const COASTAL_RANGE_KM = 80;
const ADSB_RANGE_KM = 400;

/** Long-range air surveillance radars, which also see ships within their horizon. */
const AIR: readonly Site[] = [
  ['ie', 'Ireland', -8.0, 53.0, 150],
  ['is', 'Iceland', -22.0, 64.0, 200],
  ['fo', 'Faroe Islands', -7.0, 62.0, 300],
  ['fr-centre', 'Central France', 2.5, 47.0, 200],
  ['fr-south', 'Southern France', 4.5, 44.0, 300],
  ['fr-corsica', 'Corsica', 9.0, 42.2, 400],
  ['es-centre', 'Central Spain', -3.7, 40.5, 700],
  ['es-north', 'Northern Spain', -5.5, 43.0, 500],
  ['es-south', 'Southern Spain', -5.0, 37.0, 400],
  ['es-east', 'Catalonia', 1.5, 41.8, 300],
  ['es-balearics', 'Balearic Islands', 2.9, 39.6, 300],
  ['pt', 'Portugal', -8.5, 39.5, 300],
  ['it-north', 'Northern Italy', 10.0, 45.5, 200],
  ['it-centre', 'Central Italy', 12.5, 42.5, 300],
  ['it-south', 'Southern Italy', 16.0, 40.0, 400],
  ['it-sicily', 'Sicily', 14.5, 37.5, 500],
  ['it-sardinia', 'Sardinia', 9.0, 40.0, 400],
  ['de-north', 'Northern Germany', 9.5, 53.5, 60],
  ['de-west', 'Western Germany', 7.0, 51.0, 300],
  ['de-east', 'Eastern Germany', 13.0, 52.0, 100],
  ['de-south', 'Southern Germany', 11.0, 48.5, 500],
  ['ch', 'Switzerland', 8.2, 46.8, 1500],
  ['at', 'Austria', 14.0, 47.5, 1000],
  ['cz', 'Czechia', 15.5, 49.8, 500],
  ['pl-north', 'Northern Poland', 17.0, 53.5, 150],
  ['pl-east', 'Eastern Poland', 20.5, 52.0, 150],
  ['pl-south', 'Southern Poland', 20.0, 50.0, 300],
  ['sk', 'Slovakia', 19.5, 48.7, 800],
  ['hu', 'Hungary', 19.5, 47.0, 200],
  ['dk-east', 'Zealand', 12.0, 55.5, 80],
  ['no-central', 'Central Norway', 10.5, 63.5, 300],
  ['no-north', 'Northern Norway', 16.0, 68.5, 400],
  ['no-finnmark', 'Finnmark', 25.0, 70.0, 300],
  ['se-south', 'Southern Sweden', 14.0, 56.5, 150],
  ['se-east', 'Eastern Sweden', 18.0, 59.5, 100],
  ['se-gotland', 'Gotland', 18.5, 57.5, 80],
  ['se-north', 'Northern Sweden', 20.0, 64.5, 300],
  ['se-lapland', 'Swedish Lapland', 21.5, 67.5, 500],
  ['fi-south', 'Southern Finland', 25.0, 60.8, 150],
  ['fi-central', 'Central Finland', 26.5, 63.5, 200],
  ['fi-lapland', 'Finnish Lapland', 26.5, 67.5, 400],
  ['ee', 'Estonia', 25.0, 59.0, 100],
  ['lv', 'Latvia', 24.5, 56.8, 100],
  ['lt', 'Lithuania', 23.5, 55.0, 150],
  ['by-centre', 'Central Belarus', 27.5, 53.8, 250],
  ['by-west', 'Western Belarus', 25.0, 52.5, 200],
  ['by-north', 'Northern Belarus', 30.5, 55.0, 200],
  ['ua-north', 'Northern Ukraine', 30.5, 50.5, 200],
  ['ua-west', 'Western Ukraine', 24.5, 49.5, 400],
  ['ua-south', 'Southern Ukraine', 30.5, 46.8, 100],
  ['ua-east', 'Eastern Ukraine', 36.0, 49.5, 200],
  ['ua-southeast', 'South-eastern Ukraine', 34.5, 47.5, 100],
  ['md', 'Moldova', 28.5, 47.0, 200],
  ['ro-south', 'Southern Romania', 26.0, 44.5, 100],
  ['ro-centre', 'Transylvania', 24.0, 46.5, 600],
  ['ro-coast', 'Romanian coast', 28.5, 44.3, 100],
  ['bg-west', 'Western Bulgaria', 23.5, 42.5, 800],
  ['bg-coast', 'Bulgarian coast', 27.5, 43.0, 200],
  ['si', 'Slovenia', 14.5, 46.0, 600],
  ['hr-north', 'Northern Croatia', 16.0, 45.5, 200],
  ['hr-coast', 'Dalmatia', 15.5, 43.8, 500],
  ['ba', 'Bosnia and Herzegovina', 18.0, 44.0, 900],
  ['rs', 'Serbia', 20.5, 44.5, 200],
  ['me', 'Montenegro', 19.2, 42.5, 800],
  ['al', 'Albania', 20.0, 41.0, 700],
  ['mk', 'North Macedonia', 21.5, 41.8, 700],
  ['gr-south', 'Southern Greece', 23.5, 38.2, 500],
  ['gr-north', 'Northern Greece', 22.5, 40.5, 500],
  ['gr-crete', 'Crete', 25.0, 35.3, 800],
  ['gr-aegean', 'Aegean islands', 26.5, 39.0, 400],
  ['cy', 'Cyprus', 33.0, 35.0, 900],
  ['mt', 'Malta', 14.4, 35.9, 200],
  ['tr-thrace', 'Thrace', 28.0, 41.2, 300],
  ['tr-west', 'Western Turkey', 27.0, 38.5, 500],
  ['tr-south', 'South-western Turkey', 30.5, 37.0, 1000],
  ['tr-centre', 'Central Turkey', 33.0, 39.9, 1000],
  ['tr-black-sea', 'Turkish Black Sea coast', 35.5, 41.5, 500],
  ['tr-north-east', 'North-eastern Turkey', 39.5, 41.0, 800],
  ['tr-east', 'Eastern Turkey', 39.0, 38.5, 1200],
  ['tr-south-east', 'Southern Turkey', 36.5, 37.0, 600],
  ['ru-kaliningrad', 'Kaliningrad', 20.5, 54.7, 50],
  ['ru-north-west', 'North-west Russia', 30.0, 60.0, 100],
  ['ru-centre', 'Central Russia', 37.5, 55.7, 200],
  ['ru-kola', 'Kola Peninsula', 33.0, 68.5, 300],
  ['ru-arkhangelsk', 'Arkhangelsk region', 40.5, 64.5, 50],
  ['ru-west', 'Western Russia', 32.0, 54.5, 250],
  ['ru-south-west', 'South-western Russia', 39.2, 51.5, 200],
  ['ru-south', 'Southern Russia', 39.5, 47.5, 100],
  ['ru-krasnodar', 'Krasnodar region', 38.5, 45.0, 100],
  ['ru-crimea', 'Crimea', 34.0, 45.0, 300],
  ['ru-volga', 'Lower Volga', 44.5, 48.7, 100],
  ['ru-samara', 'Middle Volga', 50.0, 53.2, 150],
  ['ru-kazan', 'Tatarstan', 49.0, 55.8, 150],
  ['ru-nizhny', 'Nizhny Novgorod region', 44.0, 56.3, 150],
  ['ru-perm', 'Perm region', 56.0, 58.0, 200],
  ['ru-ufa', 'Bashkortostan', 56.0, 54.7, 200],
  ['ru-komi', 'Komi', 50.8, 61.7, 150],
  ['ru-pechora', 'Pechora region', 57.0, 65.0, 100],
  ['ru-karelia', 'Karelia', 34.4, 61.8, 150],
  ['ru-vologda', 'Vologda region', 40.0, 59.2, 150],
  ['ru-orenburg', 'Orenburg region', 55.0, 51.8, 150],
  ['ru-astrakhan', 'Astrakhan region', 48.0, 46.3, 0],
  ['ru-dagestan', 'Dagestan', 47.5, 43.0, 300],
];

/** Space-watching early-warning radars: outlines only on the map, they reach thousands of km. */
const EARLY_WARNING: readonly Site[] = [
  ['ew-north-norway', 'Northern Norway', 30.0, 70.3, 100],
  ['ew-north-west-russia', 'North-west Russia', 30.5, 60.3, 100],
  ['ew-south-russia', 'Southern Russia', 41.0, 45.0, 200],
  ['ew-turkey', 'Eastern Turkey', 38.0, 38.5, 1500],
];

/** Coastal surface radars (vessel traffic and coast watch): ships only, short range. */
const COASTAL: readonly Site[] = [
  ['cs-dover', 'Strait of Dover', 1.3, 51.1, 100],
  ['cs-skagen', 'Skagerrak', 10.6, 57.7, 40],
  ['cs-oresund', 'Øresund', 12.7, 55.9, 60],
  ['cs-fehmarn', 'Fehmarn Belt', 11.2, 54.5, 50],
  ['cs-bornholm', 'Bornholm', 14.9, 55.1, 150],
  ['cs-gdansk', 'Gulf of Gdańsk', 18.7, 54.6, 60],
  ['cs-klaipeda', 'Lithuanian coast', 21.1, 55.7, 60],
  ['cs-ventspils', 'Courland', 21.6, 57.4, 60],
  ['cs-saaremaa', 'Saaremaa', 22.0, 58.0, 60],
  ['cs-hiiumaa', 'Hiiumaa', 22.6, 58.9, 60],
  ['cs-tallinn', 'Gulf of Finland west', 24.7, 59.5, 60],
  ['cs-kotka', 'Gulf of Finland east', 26.9, 60.4, 60],
  ['cs-hanko', 'Hanko', 23.0, 59.8, 60],
  ['cs-aland', 'Åland', 19.9, 60.1, 80],
  ['cs-stockholm', 'Stockholm archipelago', 18.9, 59.3, 60],
  ['cs-gotland', 'Gotland', 18.3, 57.6, 60],
  ['cs-kalmar', 'Kalmar Sound', 16.4, 56.7, 60],
  ['cs-bosporus', 'Bosporus', 29.1, 41.2, 150],
  ['cs-dardanelles', 'Dardanelles', 26.4, 40.1, 150],
  ['cs-gibraltar', 'Strait of Gibraltar', -5.35, 36.1, 300],
  ['cs-messina', 'Strait of Messina', 15.6, 38.2, 200],
  ['cs-otranto', 'Strait of Otranto', 18.5, 40.1, 100],
  ['cs-kerch', 'Kerch Strait', 36.6, 45.3, 50],
];

/** ADS-B ground receivers: a notional sample of the many community and commercial receivers. */
const ADSB: readonly Site[] = [
  ['ab-london', 'London', -0.1, 51.5, 60],
  ['ab-manchester', 'Manchester', -2.2, 53.5, 80],
  ['ab-glasgow', 'Glasgow', -4.3, 55.9, 60],
  ['ab-inverness', 'Inverness', -4.2, 57.5, 60],
  ['ab-dublin', 'Dublin', -6.3, 53.3, 60],
  ['ab-reykjavik', 'Reykjavík', -21.9, 64.1, 60],
  ['ab-torshavn', 'Tórshavn', -6.8, 62.0, 60],
  ['ab-paris', 'Paris', 2.3, 48.9, 80],
  ['ab-lyon', 'Lyon', 4.8, 45.8, 200],
  ['ab-bordeaux', 'Bordeaux', -0.6, 44.8, 60],
  ['ab-brest', 'Brest', -4.5, 48.4, 80],
  ['ab-marseille', 'Marseille', 5.4, 43.3, 80],
  ['ab-madrid', 'Madrid', -3.7, 40.4, 700],
  ['ab-barcelona', 'Barcelona', 2.2, 41.4, 80],
  ['ab-seville', 'Seville', -6.0, 37.4, 60],
  ['ab-lisbon', 'Lisbon', -9.1, 38.7, 80],
  ['ab-coruna', 'A Coruña', -8.4, 43.4, 60],
  ['ab-milan', 'Milan', 9.2, 45.5, 150],
  ['ab-rome', 'Rome', 12.5, 41.9, 80],
  ['ab-bari', 'Bari', 16.9, 41.1, 60],
  ['ab-palermo', 'Palermo', 13.4, 38.1, 60],
  ['ab-cagliari', 'Cagliari', 9.1, 39.2, 60],
  ['ab-amsterdam', 'Amsterdam', 4.9, 52.4, 40],
  ['ab-frankfurt', 'Frankfurt', 8.7, 50.1, 150],
  ['ab-berlin', 'Berlin', 13.4, 52.5, 80],
  ['ab-munich', 'Munich', 11.6, 48.1, 550],
  ['ab-hamburg', 'Hamburg', 10.0, 53.6, 40],
  ['ab-zurich', 'Zürich', 8.5, 47.4, 450],
  ['ab-vienna', 'Vienna', 16.4, 48.2, 200],
  ['ab-oslo', 'Oslo', 10.7, 59.9, 100],
  ['ab-bergen', 'Bergen', 5.3, 60.4, 100],
  ['ab-trondheim', 'Trondheim', 10.4, 63.4, 100],
  ['ab-tromso', 'Tromsø', 18.9, 69.6, 100],
  ['ab-stockholm', 'Stockholm', 18.1, 59.3, 60],
  ['ab-lulea', 'Luleå', 22.1, 65.6, 60],
  ['ab-copenhagen', 'Copenhagen', 12.6, 55.7, 40],
  ['ab-helsinki', 'Helsinki', 24.9, 60.2, 60],
  ['ab-oulu', 'Oulu', 25.5, 65.0, 60],
  ['ab-tallinn', 'Tallinn', 24.7, 59.4, 60],
  ['ab-riga', 'Riga', 24.1, 56.9, 60],
  ['ab-vilnius', 'Vilnius', 25.3, 54.7, 150],
  ['ab-warsaw', 'Warsaw', 21.0, 52.2, 120],
  ['ab-gdansk', 'Gdańsk', 18.6, 54.4, 60],
  ['ab-krakow', 'Kraków', 19.9, 50.1, 250],
  ['ab-prague', 'Prague', 14.4, 50.1, 250],
  ['ab-budapest', 'Budapest', 19.0, 47.5, 150],
  ['ab-zagreb', 'Zagreb', 16.0, 45.8, 150],
  ['ab-belgrade', 'Belgrade', 20.5, 44.8, 150],
  ['ab-sarajevo', 'Sarajevo', 18.4, 43.9, 550],
  ['ab-sofia', 'Sofia', 23.3, 42.7, 600],
  ['ab-bucharest', 'Bucharest', 26.1, 44.4, 100],
  ['ab-cluj', 'Cluj-Napoca', 23.6, 46.8, 400],
  ['ab-chisinau', 'Chișinău', 28.8, 47.0, 100],
  ['ab-skopje', 'Skopje', 21.4, 42.0, 300],
  ['ab-tirana', 'Tirana', 19.8, 41.3, 150],
  ['ab-athens', 'Athens', 23.7, 38.0, 150],
  ['ab-thessaloniki', 'Thessaloniki', 22.9, 40.6, 60],
  ['ab-istanbul', 'Istanbul', 29.0, 41.0, 100],
  ['ab-ankara', 'Ankara', 32.9, 39.9, 900],
  ['ab-izmir', 'İzmir', 27.1, 38.4, 60],
  ['ab-antalya', 'Antalya', 30.7, 36.9, 60],
  ['ab-trabzon', 'Trabzon', 39.7, 41.0, 60],
  ['ab-erzurum', 'Erzurum', 41.3, 39.9, 1900],
  ['ab-nicosia', 'Nicosia', 33.4, 35.2, 150],
  ['ab-valletta', 'Valletta', 14.5, 35.9, 60],
  ['ab-kyiv', 'Kyiv', 30.5, 50.4, 200],
  ['ab-lviv', 'Lviv', 24.0, 49.8, 300],
  ['ab-odesa', 'Odesa', 30.7, 46.5, 60],
  ['ab-kharkiv', 'Kharkiv', 36.2, 50.0, 150],
  ['ab-dnipro', 'Dnipro', 35.0, 48.5, 150],
  ['ab-minsk', 'Minsk', 27.6, 53.9, 250],
  ['ab-homel', 'Homel', 31.0, 52.4, 150],
  ['ab-moscow', 'Moscow', 37.6, 55.8, 200],
  ['ab-st-petersburg', 'St Petersburg', 30.3, 59.9, 60],
  ['ab-murmansk', 'Murmansk', 33.1, 69.0, 100],
  ['ab-arkhangelsk', 'Arkhangelsk', 40.5, 64.5, 40],
  ['ab-kaliningrad', 'Kaliningrad', 20.5, 54.7, 40],
  ['ab-nizhny', 'Nizhny Novgorod', 44.0, 56.3, 150],
  ['ab-kazan', 'Kazan', 49.1, 55.8, 100],
  ['ab-samara', 'Samara', 50.1, 53.2, 100],
  ['ab-volgograd', 'Volgograd', 44.5, 48.7, 100],
  ['ab-rostov', 'Rostov-on-Don', 39.7, 47.2, 100],
  ['ab-krasnodar', 'Krasnodar', 39.0, 45.0, 60],
  ['ab-voronezh', 'Voronezh', 39.2, 51.7, 150],
  ['ab-perm', 'Perm', 56.2, 58.0, 150],
  ['ab-ufa', 'Ufa', 56.0, 54.7, 150],
  ['ab-syktyvkar', 'Syktyvkar', 50.8, 61.7, 100],
  ['ab-yaroslavl', 'Yaroslavl', 39.9, 57.6, 100],
  ['ab-smolensk', 'Smolensk', 32.0, 54.8, 250],
  ['ab-orenburg', 'Orenburg', 55.1, 51.8, 100],
  ['ab-astrakhan', 'Astrakhan', 48.0, 46.3, 40],
  ['ab-makhachkala', 'Makhachkala', 47.5, 43.0, 40],
  ['ab-petrozavodsk', 'Petrozavodsk', 34.4, 61.8, 100],
  ['ab-kirov', 'Kirov', 49.7, 58.6, 150],
  ['ab-naryan-mar', 'Naryan-Mar', 53.0, 67.6, 40],
];

/** AIS shore stations, on headlands and masts along every European coast. */
const AIS: readonly Site[] = [
  ['ais-dover', 'Dover', 1.3, 51.1, 200],
  ['ais-humber', 'Humber', 0.1, 53.6, 200],
  ['ais-aberdeen', 'Aberdeen', -2.1, 57.1, 200],
  ['ais-shetland', 'Shetland', -1.2, 60.2, 200],
  ['ais-falmouth', 'Falmouth', -5.1, 50.1, 200],
  ['ais-holyhead', 'Holyhead', -4.6, 53.3, 200],
  ['ais-stornoway', 'Stornoway', -6.4, 58.2, 200],
  ['ais-belfast', 'Belfast Lough', -5.9, 54.6, 200],
  ['ais-cork', 'Cork', -8.3, 51.8, 200],
  ['ais-galway', 'Galway', -9.1, 53.3, 200],
  ['ais-reykjavik', 'Reykjavík', -22.0, 64.1, 200],
  ['ais-faroe', 'Faroe Islands', -6.8, 62.0, 200],
  ['ais-den-helder', 'Den Helder', 4.8, 52.9, 200],
  ['ais-ostend', 'Ostend', 2.9, 51.2, 200],
  ['ais-rotterdam', 'Rotterdam', 4.1, 52.0, 200],
  ['ais-cuxhaven', 'Cuxhaven', 8.7, 53.9, 200],
  ['ais-esbjerg', 'Esbjerg', 8.4, 55.5, 200],
  ['ais-skagen', 'Skagen', 10.6, 57.7, 200],
  ['ais-stavanger', 'Stavanger', 5.7, 59.0, 200],
  ['ais-bergen', 'Bergen', 5.0, 60.4, 200],
  ['ais-alesund', 'Ålesund', 6.2, 62.5, 200],
  ['ais-bodo', 'Bodø', 14.4, 67.3, 200],
  ['ais-tromso', 'Tromsø', 18.9, 69.7, 200],
  ['ais-hammerfest', 'Hammerfest', 23.7, 70.7, 200],
  ['ais-vardo', 'Vardø', 31.1, 70.4, 200],
  ['ais-murmansk', 'Kola Bay', 33.1, 69.1, 200],
  ['ais-arkhangelsk', 'White Sea', 40.5, 64.6, 200],
  ['ais-gothenburg', 'Gothenburg', 11.8, 57.7, 200],
  ['ais-kiel', 'Kiel', 10.2, 54.4, 200],
  ['ais-rostock', 'Rostock', 12.1, 54.2, 200],
  ['ais-bornholm', 'Bornholm', 14.9, 55.1, 200],
  ['ais-gdansk', 'Gdańsk', 18.7, 54.4, 200],
  ['ais-baltiysk', 'Baltiysk', 20.0, 54.9, 200],
  ['ais-klaipeda', 'Klaipėda', 21.1, 55.7, 200],
  ['ais-liepaja', 'Liepāja', 21.0, 56.5, 200],
  ['ais-ventspils', 'Ventspils', 21.6, 57.4, 200],
  ['ais-riga', 'Gulf of Riga', 24.0, 57.0, 200],
  ['ais-saaremaa', 'Saaremaa', 22.0, 58.0, 200],
  ['ais-tallinn', 'Tallinn', 24.7, 59.5, 200],
  ['ais-helsinki', 'Helsinki', 24.9, 60.1, 200],
  ['ais-kotka', 'Kotka', 26.9, 60.4, 200],
  ['ais-st-petersburg', 'St Petersburg', 30.2, 59.9, 200],
  ['ais-hanko', 'Hanko', 23.0, 59.8, 200],
  ['ais-aland', 'Åland', 19.9, 60.1, 200],
  ['ais-turku', 'Turku', 22.2, 60.4, 200],
  ['ais-gotland', 'Gotland', 18.3, 57.6, 200],
  ['ais-karlskrona', 'Karlskrona', 15.6, 56.1, 200],
  ['ais-kalmar', 'Kalmar', 16.4, 56.7, 200],
  ['ais-stockholm', 'Stockholm', 18.9, 59.3, 200],
  ['ais-gavle', 'Gävle', 17.2, 60.7, 200],
  ['ais-sundsvall', 'Sundsvall', 17.3, 62.4, 200],
  ['ais-vaasa', 'Vaasa', 21.6, 63.1, 200],
  ['ais-lulea', 'Luleå', 22.1, 65.6, 200],
  ['ais-oulu', 'Oulu', 25.4, 65.0, 200],
  ['ais-cherbourg', 'Cherbourg', -1.6, 49.6, 200],
  ['ais-brest', 'Brest', -4.6, 48.4, 200],
  ['ais-la-rochelle', 'La Rochelle', -1.2, 46.2, 200],
  ['ais-bilbao', 'Bilbao', -3.0, 43.4, 200],
  ['ais-coruna', 'A Coruña', -8.4, 43.4, 200],
  ['ais-porto', 'Porto', -8.7, 41.2, 200],
  ['ais-lisbon', 'Lisbon', -9.2, 38.7, 200],
  ['ais-cadiz', 'Cádiz', -6.3, 36.5, 200],
  ['ais-gibraltar', 'Gibraltar', -5.35, 36.1, 200],
  ['ais-cartagena', 'Cartagena', -1.0, 37.6, 200],
  ['ais-valencia', 'Valencia', -0.3, 39.5, 200],
  ['ais-barcelona', 'Barcelona', 2.2, 41.4, 200],
  ['ais-marseille', 'Marseille', 5.4, 43.3, 200],
  ['ais-genoa', 'Genoa', 8.9, 44.4, 200],
  ['ais-ajaccio', 'Ajaccio', 8.7, 41.9, 200],
  ['ais-cagliari', 'Cagliari', 9.1, 39.2, 200],
  ['ais-naples', 'Naples', 14.3, 40.8, 200],
  ['ais-palermo', 'Palermo', 13.4, 38.1, 200],
  ['ais-malta', 'Malta', 14.5, 35.9, 200],
  ['ais-messina', 'Messina', 15.6, 38.2, 200],
  ['ais-taranto', 'Taranto', 17.2, 40.5, 200],
  ['ais-brindisi', 'Brindisi', 17.9, 40.6, 200],
  ['ais-ancona', 'Ancona', 13.5, 43.6, 200],
  ['ais-venice', 'Venice', 12.3, 45.4, 200],
  ['ais-split', 'Split', 16.4, 43.5, 200],
  ['ais-dubrovnik', 'Dubrovnik', 18.1, 42.6, 200],
  ['ais-durres', 'Durrës', 19.4, 41.3, 200],
  ['ais-corfu', 'Corfu', 19.9, 39.6, 200],
  ['ais-piraeus', 'Piraeus', 23.6, 37.9, 200],
  ['ais-thessaloniki', 'Thessaloniki', 22.9, 40.6, 200],
  ['ais-heraklion', 'Heraklion', 25.1, 35.3, 200],
  ['ais-rhodes', 'Rhodes', 28.2, 36.4, 200],
  ['ais-izmir', 'İzmir', 27.1, 38.4, 200],
  ['ais-canakkale', 'Çanakkale', 26.4, 40.1, 200],
  ['ais-istanbul', 'Istanbul', 29.0, 41.0, 200],
  ['ais-antalya', 'Antalya', 30.7, 36.9, 200],
  ['ais-mersin', 'Mersin', 34.6, 36.8, 200],
  ['ais-limassol', 'Limassol', 33.0, 34.7, 200],
  ['ais-burgas', 'Burgas', 27.5, 42.5, 200],
  ['ais-varna', 'Varna', 27.9, 43.2, 200],
  ['ais-constanta', 'Constanța', 28.7, 44.2, 200],
  ['ais-odesa', 'Odesa', 30.7, 46.5, 200],
  ['ais-crimea', 'Crimea', 33.5, 44.6, 200],
  ['ais-novorossiysk', 'Novorossiysk', 37.8, 44.7, 200],
  ['ais-sochi', 'Sochi', 39.7, 43.6, 200],
  ['ais-batumi', 'Batumi', 41.6, 41.6, 200],
  ['ais-trabzon', 'Trabzon', 39.7, 41.0, 200],
  ['ais-samsun', 'Samsun', 36.3, 41.3, 200],
  ['ais-sinop', 'Sinop', 35.2, 42.0, 200],
  ['ais-zonguldak', 'Zonguldak', 31.8, 41.5, 200],
  ['ais-azov', 'Sea of Azov', 37.5, 47.1, 200],
  ['ais-taganrog', 'Taganrog', 38.9, 47.2, 200],
  ['ais-astrakhan', 'Volga delta', 47.9, 45.8, 200],
  ['ais-makhachkala', 'Makhachkala', 47.5, 43.0, 200],
];

const toSensor =
  (kind: Sensor['kind'], spec: Sensor['spec'], label: string) =>
  ([id, place, lon, lat, altM]: Site): Sensor => ({
    id,
    name: `${label} ${place} (notional)`.trim(),
    kind,
    spec,
    mount: { type: 'fixed', lon, lat, altM },
    source: NOTIONAL,
  });

export const EUROPE_RADARS: readonly Sensor[] = [
  ...CIVIL_RADARS,
  ...AIR.filter(([, , lon, lat]) => !hasRealRadarNear(lon, lat)).map(
    toSensor('air-surveillance', { rangeKm: AIR_RANGE_KM, domains: ['air', 'surface'] }, ''),
  ),
  ...EARLY_WARNING.map(
    toSensor('early-warning', { rangeKm: EARLY_WARNING_RANGE_KM, domains: ['space'] }, 'EW'),
  ),
  ...COASTAL.map(toSensor('coastal', { rangeKm: COASTAL_RANGE_KM, domains: ['surface'] }, 'Coastal')),
];

/**
 * The radars of wider Europe, added behind the UK-centred scenarios. Early-warning radars are left
 * out: they reach thousands of kilometres and would rewrite the space lessons.
 */
export const BACKDROP_RADARS: readonly Sensor[] = EUROPE_RADARS.filter((s) => s.kind !== 'early-warning');

export const withBackdrop = (s: Scenario, extra: readonly Sensor[] = []): Scenario => {
  const behind = [...BACKDROP_RADARS, ...extra];
  return { ...s, sensors: [...s.sensors, ...behind], backdrop: new Set(behind.map((r) => r.id)) };
};

export const ADSB_RECEIVERS: readonly Sensor[] = ADSB.map(
  toSensor('ads-b', { rangeKm: ADSB_RANGE_KM, domains: ['ads-b'] }, 'ADS-B'),
);

export const AIS_STATIONS: readonly Sensor[] = AIS.map(
  toSensor('ais', { rangeKm: AIS_RANGE_KM, domains: ['ais'] }, 'AIS'),
);

/** Every fixed sensor: the UK set and its neighbours, plus the rest of Europe in all three layers. */
export const EUROPE_SENSORS: readonly Sensor[] = [
  ...FIXED_SENSORS,
  ...EUROPE_RADARS,
  ...ADSB_RECEIVERS,
  ...AIS_STATIONS,
];

/** The whole map: the Atlantic edge to the Urals, the Arctic coast to the Mediterranean. */
export const EUROPE_BOUNDS: Bounds = { west: -25, south: 34, east: 62, north: 71 };

/** Fixed sensors that can matter inside bounds: their site within marginDeg of it. */
export const sensorsNear = (sensors: readonly Sensor[], b: Bounds, marginDeg = 3): readonly Sensor[] =>
  sensors.filter(
    (s) =>
      s.mount.type !== 'fixed' ||
      (s.mount.lon >= b.west - marginDeg &&
        s.mount.lon <= b.east + marginDeg &&
        s.mount.lat >= b.south - marginDeg &&
        s.mount.lat <= b.north + marginDeg),
  );

/** The three map layers, switched on and off together. */
export type Layer = 'radar' | 'ads-b' | 'ais';

export const LAYERS: readonly { readonly id: Layer; readonly label: string }[] = [
  { id: 'radar', label: 'Radar' },
  { id: 'ads-b', label: 'ADS-B receivers' },
  { id: 'ais', label: 'AIS stations' },
];

export const layerOf = (s: Sensor): Layer =>
  s.kind === 'ads-b' ? 'ads-b' : s.kind === 'ais' ? 'ais' : 'radar';

/** Ids of the scenario's sensors in hidden layers, to switch off along with any chosen one by one. */
export const hiddenIds = (sensors: readonly Sensor[], hidden: ReadonlySet<Layer>): ReadonlySet<string> =>
  new Set(sensors.filter((s) => hidden.has(layerOf(s))).map((s) => s.id));

/** For the link: "ads-b,ais" hides those layers. */
export const decodeLayers = (text: string | null): ReadonlySet<Layer> =>
  new Set(
    (text ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter((x): x is Layer => LAYERS.some((l) => l.id === x)),
  );
