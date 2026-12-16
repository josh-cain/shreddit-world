// Builds seeds/races.sql from the demo race data below.
//
//   npm run db:build-seed      then   npm run db:seed:local   (or db:seed:remote)
//
// Edit the races here rather than in the .sql file. The output is safe to run
// again and again: races are upserted by slug (so edits here update existing
// rows), and demo registrations are skipped if they already exist.
//
// All races, organizers and riders are fictional. Rider emails use example.com.
// Photos are keys from src/photo-credits.json (see scripts/fetch-photos.mjs).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lines = (...l) => l.join('\n');

/** Demo races. `demo_riders` is how many fake registrations to seed. */
export const RACES = [
  {
    slug: 'frost-bite-fatbike-2027',
    name: 'Frost Bite Fat Bike Race',
    discipline: 'fatbike',
    tagline: 'Groomed snow singletrack, a bonfire finish and the warmest crowd in the U.P.',
    hero_image: 'fatbike-snow',
    start_date: '2027-02-06', start_time: '10:00', registration_closes: '2027-02-03',
    city: 'Marquette', region: 'MI', venue: 'Lakeview Nordic Center',
    distance_km: 30, elevation_m: 420,
    categories: 'Open Men,Open Women,Singlespeed,Masters 50+,Short Course',
    entry_fee_cents: 6500, capacity: 120, demo_riders: 88,
    organizer: 'North Woods Riders',
    description: lines(
      'Two laps of freshly groomed snow singletrack that wind through hemlock and birch above the lake. The trail crew packs it the night before, so expect a firm, fast surface unless the lake-effect snow has other ideas.',
      'Short Course riders do one lap. Everyone finishes at the bonfire with hot cocoa, chili and a very loud cowbell section.',
    ),
    course: lines(
      '15 km lap, 210 m of climbing per lap',
      'Mostly rolling with one long switchback climb at km 9',
      'Minimum tire width 3.8 in. Studs allowed but not needed most years',
      'Course closes at 1:30 PM. Riders still out are pulled at the end of lap one',
    ),
    schedule: lines(
      'Fri 4:00 PM | Packet pickup at the lodge',
      'Sat 8:30 AM | Day-of packet pickup and warm-up',
      'Sat 9:45 AM | Rider meeting',
      'Sat 10:00 AM | Mass start, all categories',
      'Sat 1:30 PM | Course closes',
      'Sat 2:00 PM | Awards at the bonfire',
    ),
    fee_tiers: lines('Early bird (through Dec 31) | $55', 'Standard | $65', 'Short Course | $40', 'Juniors 17 and under | $25'),
    included: lines('Timing chip and number plate', 'Finish-line chili and cocoa', 'Frost Bite toque', 'Heated warming hut at the start'),
  },
  {
    slug: 'frozen-delta-fat-50-2027',
    name: 'Frozen Delta Fat 50',
    discipline: 'fatbike',
    tagline: '50 km on a frozen river delta with glacier views the whole way.',
    hero_image: 'fatbike-glacier',
    start_date: '2027-03-06', start_time: '09:00', registration_closes: '2027-02-27',
    city: 'Palmer', region: 'AK', venue: 'Delta Flats trailhead',
    distance_km: 50, elevation_m: 260,
    categories: 'Open Men,Open Women,Masters 50+,Tandem',
    entry_fee_cents: 9000, capacity: 80, demo_riders: 37,
    organizer: 'Chugach Fat Tire Club',
    description: lines(
      'A self-supported point-to-point across a frozen river delta, with the glacier in your face for the last 15 km. Conditions change fast up here, so the course can shorten on race morning if wind loads the trail.',
      'Mandatory gear check at packet pickup. This is a serious winter event, and we would rather you show up over-prepared.',
    ),
    course: lines(
      'Point to point, 50 km, nearly flat',
      'Snowmachine-packed trail on river ice and gravel bars',
      'One checkpoint at km 25 with a fire and hot water',
      'Shuttle back to the start leaves every 30 minutes from the finish',
    ),
    schedule: lines(
      'Fri 5:00 PM | Packet pickup and mandatory gear check',
      'Sat 7:30 AM | Shuttle to the start',
      'Sat 9:00 AM | Start',
      'Sat 4:00 PM | Finish closes, awards and soup',
    ),
    fee_tiers: lines('Standard | $90', 'Tandem (per team) | $150'),
    included: lines('Finish shuttle', 'Checkpoint fire and hot water', 'Finisher patch', 'Post-race soup'),
  },
  {
    slug: 'hill-country-hundo-2027',
    name: 'Hill Country Hundo',
    discipline: 'gravel',
    tagline: 'Limestone roads, low-water crossings and a taco truck at the finish.',
    hero_image: 'gravel-basin',
    start_date: '2027-03-13', start_time: '07:30', registration_closes: '2027-03-06',
    city: 'Fredericksburg', region: 'TX', venue: 'Main Street fairgrounds',
    distance_km: 100, elevation_m: 1200,
    categories: 'Open Men,Open Women,Masters 50+,Tandem,Hundo-Lite 60 km',
    entry_fee_cents: 8000, capacity: 350, demo_riders: 214,
    organizer: 'Shreddit Racing Collective',
    description: lines(
      'A spring classic on Hill Country ranch roads. Expect chunky limestone, a handful of creek crossings and long views across wildflower season.',
      'The Hundo-Lite takes the first big loop and cuts back to town at km 35, perfect for a first gravel race.',
    ),
    course: lines(
      '100 km, about 80 percent gravel',
      'Two aid stations (km 38 and km 70) with water, electrolyte and snacks',
      'Three low-water crossings. Expect wet feet',
      'Recommended tires 40 mm or wider',
    ),
    schedule: lines(
      'Fri 3:00 PM | Packet pickup and expo',
      'Sat 6:30 AM | Day-of packet pickup',
      'Sat 7:30 AM | Hundo start',
      'Sat 7:45 AM | Hundo-Lite start',
      'Sat 1:00 PM | Podiums and tacos',
      'Sat 5:00 PM | Course closes',
    ),
    fee_tiers: lines('Early bird (through Jan 15) | $70', 'Standard | $80', 'Hundo-Lite | $55', 'Tandem (per team) | $130'),
    included: lines('Two stocked aid stations', 'Finish-line taco ticket', 'Timing and live results', 'Event socks'),
  },
  {
    slug: 'gravel-grinder-of-doom-2027',
    name: 'Gravel Grinder of Doom',
    discipline: 'gravel',
    tagline: '160 km of tallgrass prairie chunk. Bring two spare tubes and a sense of humor.',
    hero_image: 'gravel-basin',
    start_date: '2027-04-17', start_time: '06:30', registration_closes: '2027-04-10',
    city: 'Council Grove', region: 'KS', venue: 'Riverwalk park',
    distance_km: 160, elevation_m: 1500,
    categories: 'Open Men,Open Women,Singlespeed,Masters 50+,Doom-Lite 80 km',
    entry_fee_cents: 9500, capacity: 400, demo_riders: 297,
    organizer: 'Shreddit Racing Collective',
    description: lines(
      'A long day on flint-and-limestone prairie roads with almost no shade and plenty of wind. The course is marked, but carry the route on your computer.',
      'Doom-Lite riders take the northern loop only and finish in time for the first round of burgers.',
    ),
    course: lines(
      '160 km loop, about 95 percent gravel',
      'Self-supported between two checkpoints (km 60 and km 115)',
      'Sharp flint on the Rattlesnake Hill section. Tubeless strongly recommended',
      'Cutoff at checkpoint 2 is 3:00 PM',
    ),
    schedule: lines(
      'Fri 2:00 PM | Packet pickup and bike check',
      'Fri 6:00 PM | Rider briefing and pasta feed',
      'Sat 6:30 AM | Full Doom start',
      'Sat 7:00 AM | Doom-Lite start',
      'Sat 9:00 PM | Finish line closes',
    ),
    fee_tiers: lines('Early bird (through Feb 1) | $85', 'Standard | $95', 'Doom-Lite | $65'),
    included: lines('Two checkpoints with water and snacks', 'Pasta feed on Friday', 'Finisher pint glass', 'Live tracking'),
  },
  {
    slug: 'rocky-top-xc-2027',
    name: 'Rocky Top XC Series #1',
    discipline: 'xc',
    tagline: 'Rooty, rocky Appalachian singletrack with series points on the line.',
    hero_image: 'xc-rock-garden',
    start_date: '2027-04-24', start_time: '09:00', registration_closes: '2027-04-21',
    city: 'Brevard', region: 'NC', venue: 'Davidson River trail center',
    distance_km: 28, elevation_m: 1000,
    categories: 'Cat 1,Cat 2,Cat 3,Junior,Masters 50+',
    entry_fee_cents: 5000, capacity: 220, demo_riders: 131,
    organizer: 'Blue Ridge Off-Road',
    description: lines(
      'Opening round of the Rocky Top series. The lap packs a long fire-road climb, a technical rock garden and a fast, rooty descent back to the start-finish.',
      'Series points go to the top 20 in each category. Juniors race free when they register with a parent or guardian.',
    ),
    course: lines(
      '7 km lap with 250 m of climbing',
      'Cat 1 four laps, Cat 2 three laps, Cat 3 and Junior two laps',
      'B-line around the rock garden adds about 20 seconds',
      'Feed zone at the top of the fire road',
    ),
    schedule: lines(
      'Sat 7:30 AM | Registration and packet pickup',
      'Sat 8:00 AM | Course open for pre-riding',
      'Sat 9:00 AM | Cat 3 and Junior start',
      'Sat 11:00 AM | Cat 2 and Masters start',
      'Sat 1:30 PM | Cat 1 start',
      'Sat 4:00 PM | Awards',
    ),
    fee_tiers: lines('Standard | $50', 'Series pass (all 5 rounds) | $210', 'Junior | Free'),
    included: lines('Chip timing and series points', 'Neutral feed zone', 'Riverside camping Friday and Saturday'),
  },
  {
    slug: 'ridge-runner-xc-2027',
    name: 'Ridge Runner XC',
    discipline: 'xc',
    tagline: 'Four laps of flowy Ozark singletrack with one mean punchy climb per lap.',
    hero_image: 'xc-singletrack',
    start_date: '2027-05-08', start_time: '08:30', registration_closes: '2027-05-05',
    city: 'Bentonville', region: 'AR', venue: 'Slaughter Pen trailhead',
    distance_km: 32, elevation_m: 900,
    categories: 'Cat 1,Cat 2,Cat 3,Junior,Masters 40+',
    entry_fee_cents: 5500, capacity: 250, demo_riders: 162,
    organizer: 'Ozark Dirt Club',
    description: lines(
      'A fast, flowy cross-country race on purpose-built singletrack. The lap is mostly smooth with machine-built berms, then kicks hard on the Ridge Wall climb before a rock-slab descent to the finish.',
      'Spectators can watch three sections from the main trailhead without walking more than 10 minutes.',
    ),
    course: lines(
      '8 km lap with 225 m of climbing',
      'Cat 1 four laps, Cat 2 three laps, Cat 3 and Junior two laps',
      'Ridge Wall climb: 600 m at 11 percent average',
      'Optional A-line drop on the final descent',
    ),
    schedule: lines(
      'Fri 4:00 PM | Packet pickup at the trailhead',
      'Sat 7:00 AM | Course open for pre-riding',
      'Sat 8:30 AM | Cat 3 and Junior start',
      'Sat 10:30 AM | Cat 2 and Masters start',
      'Sat 1:00 PM | Cat 1 start',
      'Sat 3:30 PM | Awards and local coffee',
    ),
    fee_tiers: lines('Early bird (through Mar 31) | $45', 'Standard | $55', 'Junior | $25'),
    included: lines('Chip timing', 'Pro photos of every rider', 'Post-race coffee and pastries'),
  },
  {
    slug: 'cartecay-fifty-2027',
    name: 'Cartecay Fifty',
    discipline: 'xc',
    tagline: 'A 50-mile mountain bike marathon on ridge-top singletrack and old logging roads.',
    hero_image: 'ridge-race',
    start_date: '2027-05-22', start_time: '07:30', registration_closes: '2027-05-15',
    city: 'Ellijay', region: 'GA', venue: 'Cartecay River campground',
    distance_km: 80, elevation_m: 2100,
    categories: 'Open Men,Open Women,Singlespeed,Masters 50+,Half Fifty 40 km',
    entry_fee_cents: 9500, capacity: 300, demo_riders: 241,
    organizer: 'Mountain Laurel Racing',
    description: lines(
      'A big day out in the North Georgia mountains: long ridge-top singletrack, two monster climbs on old logging roads and a 6 km descent to the river.',
      'Half Fifty riders take the first loop only and finish with plenty of time for a swim.',
    ),
    course: lines(
      '80 km, about 60 percent singletrack',
      'Three aid stations with water, electrolyte, gels and real food',
      'Drop bags available at aid 2 (km 42)',
      'Cutoff at aid 2 is 12:30 PM',
    ),
    schedule: lines(
      'Fri 3:00 PM | Packet pickup and camping opens',
      'Sat 6:30 AM | Day-of packet pickup',
      'Sat 7:30 AM | Fifty start',
      'Sat 8:00 AM | Half Fifty start',
      'Sat 2:00 PM | Awards and barbecue',
      'Sat 5:30 PM | Course closes',
    ),
    fee_tiers: lines('Early bird (through Feb 28) | $85', 'Standard | $95', 'Half Fifty | $65'),
    included: lines('Three full aid stations', 'Drop bag service', 'Barbecue plate', 'Two nights of camping'),
  },
  {
    slug: 'coastal-classic-road-2027',
    name: 'Coastal Classic Road Race',
    discipline: 'road',
    tagline: 'A rolling coastal road race with a neutral start and a sprint finish on the bluffs.',
    hero_image: null,
    start_date: '2027-06-05', start_time: '08:00', registration_closes: '2027-05-30',
    city: 'Santa Cruz', region: 'CA', venue: 'West Cliff start-finish',
    distance_km: 110, elevation_m: 1800,
    categories: 'Cat 1/2,Cat 3,Cat 4,Women Open',
    entry_fee_cents: 7000, capacity: 300, demo_riders: 176,
    organizer: 'Pacific Velo',
    description: 'A rolling road race on closed-lane coast roads with two inland climbs. The finish is a 400 m drag up to the bluffs.',
    course: lines('Three laps of a 36 km circuit', 'Neutral support from two moto vehicles', 'Centerline rule in effect'),
    schedule: lines('Sat 6:30 AM | Packet pickup', 'Sat 8:00 AM | Cat 1/2 start', 'Sat 8:10 AM | Cat 3 start', 'Sat 11:00 AM | Women Open and Cat 4 start', 'Sat 2:30 PM | Podiums'),
    fee_tiers: lines('Standard | $70', 'Junior | $30'),
    included: lines('Neutral wheel support', 'Chip timing', 'Prize purse for Cat 1/2 and Women Open'),
  },
  {
    slug: 'mill-creek-downhill-2027',
    name: 'Mill Creek Downhill',
    discipline: 'downhill',
    tagline: 'Steep, rooty, old-school downhill. Two practice days, one race run that counts.',
    hero_image: 'dh-forest',
    start_date: '2027-06-19', start_time: '09:00', registration_closes: '2027-06-12',
    city: 'Davis', region: 'WV', venue: 'Mill Creek bike park',
    distance_km: 2.4, elevation_m: null,
    categories: 'Pro,Cat 1,Cat 2,Junior,Women Open',
    entry_fee_cents: 9000, capacity: 140, demo_riders: 97,
    organizer: 'Allegheny Gravity',
    description: lines(
      'A raw, rooty forest downhill with 430 m of vertical drop. The top half is fast and open, then the track dives into the trees for a long sequence of roots, drops and off-camber turns.',
      'Full-face helmet, gloves and knee pads are required. Back protector strongly recommended.',
    ),
    course: lines('2.4 km track, 430 m vertical drop', 'Lift-served practice on Friday and Saturday morning', 'One timed seeding run and one race run'),
    schedule: lines(
      'Fri 9:00 AM | Practice (lift open until 5 PM)',
      'Sat 9:00 AM | Practice',
      'Sat 2:00 PM | Seeding run',
      'Sun 9:00 AM | Final practice',
      'Sun 12:00 PM | Race runs',
      'Sun 3:30 PM | Podiums',
    ),
    fee_tiers: lines('Standard | $90', 'Junior | $60', 'Weekend lift pass add-on | $55'),
    included: lines('Timing', 'On-course medics', 'Race plate and practice wristband'),
  },
  {
    slug: 'summit-smash-enduro-2027',
    name: 'Summit Smash Enduro',
    discipline: 'enduro',
    tagline: 'Five timed alpine descents, untimed climbs and a ridge-top transfer you will never forget.',
    hero_image: 'alpine-ridge',
    start_date: '2027-07-10', start_time: '08:00', registration_closes: '2027-07-01',
    city: 'Crested Butte', region: 'CO', venue: 'Elk Avenue base area',
    distance_km: 40, elevation_m: 2200,
    categories: 'Pro,Expert,Sport,E-Bike',
    entry_fee_cents: 12000, capacity: 200, demo_riders: 200,
    organizer: 'Red Rock Gravity',
    description: lines(
      'Five timed stages, from high-alpine scree to loamy aspen trails. Transfers are untimed but have generous cutoffs, so pace yourself above 3,000 m.',
      'Full-face helmet recommended for stage 3. E-Bike category runs the same stages with a separate start list.',
    ),
    course: lines(
      '40 km total, 2,200 m of climbing on transfers',
      'Five timed stages, 22 minutes of racing for a fast Pro',
      'No practice on stage 5. It is raced blind',
      'Transfer cutoffs posted at the rider meeting',
    ),
    schedule: lines(
      'Fri 10:00 AM | Practice on stages 1 to 4',
      'Fri 5:00 PM | Packet pickup and rider meeting',
      'Sat 8:00 AM | First riders out',
      'Sat 4:00 PM | Last rider in',
      'Sat 5:00 PM | Awards and street party',
    ),
    fee_tiers: lines('Standard | $120', 'E-Bike | $120'),
    included: lines('Timing chips for all stages', 'Two stocked aid stations', 'Shuttle back from stage 5', 'Street party dinner'),
  },
  {
    slug: 'timberline-enduro-2027',
    name: 'Timberline Enduro',
    discipline: 'enduro',
    tagline: 'Old-growth forest, hero dirt and four stages of fast, flowing descents.',
    hero_image: 'enduro-pov',
    start_date: '2027-07-24', start_time: '08:30', registration_closes: '2027-07-17',
    city: 'Oakridge', region: 'OR', venue: 'Salmon Creek staging area',
    distance_km: 45, elevation_m: 1800,
    categories: 'Pro,Expert,Sport,Masters 45+,E-Bike',
    entry_fee_cents: 11000, capacity: 180, demo_riders: 174,
    organizer: 'Cascade Loam Society',
    description: lines(
      'A forest enduro on long, natural descents through Douglas fir and moss. Two stages are shuttled, two are earned.',
      'Race proceeds fund trail maintenance in the district. Every rider gets a free trail day the weekend before.',
    ),
    course: lines('45 km total, 1,800 m climbing (two shuttled transfers)', 'Four timed stages, 4 to 8 minutes each', 'Practice allowed on all stages Friday'),
    schedule: lines(
      'Fri 9:00 AM | Practice and shuttles',
      'Fri 4:00 PM | Packet pickup',
      'Sat 8:30 AM | First riders out',
      'Sat 3:30 PM | Awards, beer and burritos',
    ),
    fee_tiers: lines('Standard | $110', 'Shuttle add-on | $35'),
    included: lines('Timing', 'Aid station at the top of stage 3', 'Post-race burrito', 'Trail day invite'),
  },
  {
    slug: 'gravity-games-dh-2027',
    name: 'Gravity Games Downhill',
    discipline: 'downhill',
    tagline: 'Two practice runs, two race runs. Fastest run counts.',
    hero_image: 'dh-speed',
    start_date: '2027-08-14', start_time: '10:00', registration_closes: '2027-08-07',
    city: 'Bend', region: 'OR', venue: 'High Desert bike park',
    distance_km: 3, elevation_m: null,
    categories: 'Pro,Cat 1,Cat 2,Junior',
    entry_fee_cents: 8500, capacity: 150, demo_riders: 109,
    organizer: 'High Desert DH',
    description: lines(
      'A fast, dusty volcanic-rock downhill with big jumps in the bottom half. The track rewards commitment.',
      'Both race runs are timed and your fastest one counts, so you get a second chance.',
    ),
    course: lines('3 km track, 650 m vertical drop', 'Big-jump line in the lower third (B-lines provided)', 'Full-face helmet, gloves and knee pads required'),
    schedule: lines(
      'Sat 8:00 AM | Packet pickup',
      'Sat 9:00 AM | Practice run 1',
      'Sat 10:00 AM | Practice run 2',
      'Sat 1:00 PM | Race run 1',
      'Sat 3:00 PM | Race run 2',
      'Sat 5:00 PM | Podiums',
    ),
    fee_tiers: lines('Standard | $85', 'Junior | $55'),
    included: lines('Lift ticket for race day', 'Timing', 'On-course medics'),
  },
  {
    slug: 'berm-burner-dual-slalom-2027',
    name: 'Berm Burner Dual Slalom',
    discipline: 'downhill',
    tagline: 'Head-to-head bracket racing on a dirt slalom course. Loud, fast, and over in 30 seconds.',
    hero_image: 'berm-aerial',
    start_date: '2027-09-04', start_time: '16:00', registration_closes: '2027-08-31',
    city: 'Duluth', region: 'MN', venue: 'Spirit Hill bike park',
    distance_km: 0.4, elevation_m: null,
    categories: 'Open Men,Open Women,Junior,Hardtail',
    entry_fee_cents: 4500, capacity: 96, demo_riders: 51,
    organizer: 'Lake Superior Gravity',
    description: lines(
      'Two riders, two parallel courses, one winner. Timed qualifying sets the bracket, then it is head-to-head knockout racing under the lights.',
      'Food trucks, a DJ and the best spectating of the season.',
    ),
    course: lines('Two parallel 400 m courses with big berms and doubles', 'Riders swap courses between runs', 'Combined time over both runs decides each heat'),
    schedule: lines('Sat 12:00 PM | Practice', 'Sat 4:00 PM | Timed qualifying', 'Sat 6:30 PM | Bracket finals under the lights', 'Sat 9:00 PM | Podiums'),
    fee_tiers: lines('Standard | $45', 'Junior | $25'),
    included: lines('Practice and race runs', 'Event T-shirt'),
  },
  {
    slug: 'alpine-loop-gran-fondo-2027',
    name: 'Alpine Loop Gran Fondo',
    discipline: 'road',
    tagline: 'Timed climbs on a big alpine loop with fully supported aid stations.',
    hero_image: null,
    start_date: '2027-09-11', start_time: '07:00', registration_closes: '2027-09-01',
    city: 'Boulder', region: 'CO', venue: 'Central Park plaza',
    distance_km: 140, elevation_m: 2700,
    categories: 'Fondo,Medio Fondo',
    entry_fee_cents: 13500, capacity: 600, demo_riders: 388,
    organizer: 'Front Range Fondos',
    description: 'A big day in the mountains with three timed climbs. Ride for the KOM, or just ride and enjoy the aid stations.',
    course: lines('Fondo 140 km and 2,700 m', 'Medio Fondo 85 km and 1,400 m', 'Three timed climbs, the rest is untimed'),
    schedule: lines('Fri 2:00 PM | Packet pickup', 'Sat 7:00 AM | Fondo start', 'Sat 7:30 AM | Medio Fondo start', 'Sat 1:00 PM | Finish festival'),
    fee_tiers: lines('Fondo | $135', 'Medio Fondo | $95'),
    included: lines('Four aid stations', 'Mechanical support', 'Finish festival meal', 'Cycling cap'),
  },
  {
    slug: 'harvest-moon-xc-2027',
    name: 'Harvest Moon XC',
    discipline: 'xc',
    tagline: 'Fall colors, fast singletrack and a cider donut at every finish line.',
    hero_image: 'forest-singletrack',
    start_date: '2027-09-25', start_time: '09:00', registration_closes: '2027-09-22',
    city: 'Waterbury', region: 'VT', venue: 'Perry Hill farm',
    distance_km: 30, elevation_m: 850,
    categories: 'Cat 1,Cat 2,Cat 3,Junior,Masters 50+,Fat Bike',
    entry_fee_cents: 5000, capacity: 200, demo_riders: 88,
    organizer: 'Green Mountain Dirt',
    description: lines(
      'A fall cross-country race on twisty hardwood singletrack. The lap mixes tight, rooty climbing with long ribbons of flow on the way back down to the farm.',
      'Kids race free in the farm-field short track at noon.',
    ),
    course: lines('7.5 km lap with 210 m of climbing', 'Cat 1 four laps, Cat 2 three laps, Cat 3 and Junior two laps', 'Leaf-covered roots. Expect them to be slick before 10 AM'),
    schedule: lines(
      'Sat 7:30 AM | Packet pickup',
      'Sat 9:00 AM | Cat 3, Junior and Fat Bike start',
      'Sat 12:00 PM | Kids short track',
      'Sat 1:00 PM | Cat 1, Cat 2 and Masters start',
      'Sat 4:00 PM | Awards and cider',
    ),
    fee_tiers: lines('Standard | $50', 'Junior | $20', 'Kids short track | Free'),
    included: lines('Chip timing', 'Cider donut and hot cider', 'Farm parking'),
  },
  {
    slug: 'fall-line-enduro-2027',
    name: 'Fall Line Enduro',
    discipline: 'enduro',
    tagline: 'Jumps, drops and steep fall-line chutes. The season finale enduro.',
    hero_image: 'jump-forest',
    start_date: '2027-10-09', start_time: '09:00', registration_closes: '2027-10-02',
    city: 'Bellingham', region: 'WA', venue: 'Galbraith north lot',
    distance_km: 32, elevation_m: 1300,
    categories: 'Pro,Expert,Sport,Junior,E-Bike',
    entry_fee_cents: 9500, capacity: 160, demo_riders: 63,
    organizer: 'Salish Shred Club',
    description: lines(
      'Four stages of steep, jump-filled forest trail to close out the season. Every stage has a mandatory B-line around its biggest feature.',
      'Costumes encouraged on stage 4. The best one wins a wheelset.',
    ),
    course: lines('32 km total, 1,300 m climbing', 'Four timed stages, 3 to 6 minutes each', 'Pre-riding allowed the weekend before'),
    schedule: lines('Sat 7:30 AM | Packet pickup', 'Sat 9:00 AM | First riders out', 'Sat 3:00 PM | Last rider in', 'Sat 4:00 PM | Awards and costume contest'),
    fee_tiers: lines('Early bird (through Aug 31) | $85', 'Standard | $95', 'Junior | $50'),
    included: lines('Timing', 'Aid station between stages 2 and 3', 'Post-race pizza'),
  },
  {
    slug: 'mudslinger-cx-2027',
    name: 'Mudslinger Cyclocross',
    discipline: 'cyclocross',
    tagline: 'Barriers, a sand pit, a run-up and, if we are lucky, rain.',
    hero_image: null,
    start_date: '2027-10-23', start_time: '09:00', registration_closes: '2027-10-20',
    city: 'Portland', region: 'OR', venue: 'Delta Park fields',
    distance_km: 25, elevation_m: 150,
    categories: 'Cat 1/2,Cat 3,Cat 4/5,Masters 40+,Juniors',
    entry_fee_cents: 4000, capacity: 180, demo_riders: 122,
    organizer: 'Rose City CX',
    description: 'Classic cyclocross on grass, mud and sand with one brutal run-up. Heckling is encouraged.',
    course: lines('2.8 km lap', 'Double barriers, a 40 m sand pit and a run-up', '45 to 60 minute races depending on category'),
    schedule: lines('Sat 8:00 AM | Course open for pre-riding', 'Sat 9:00 AM | Cat 4/5 start', 'Sat 11:00 AM | Masters 40+ start', 'Sat 1:00 PM | Cat 3 start', 'Sat 2:30 PM | Cat 1/2 start'),
    fee_tiers: lines('Standard | $40', 'Second race same day | $20', 'Juniors | $15'),
    included: lines('Pit area with power washers', 'Chip timing', 'Hand-ups at the run-up'),
  },
];

// ---------- Demo riders ----------

const FIRST = ['Ava', 'Ben', 'Cora', 'Dev', 'Elena', 'Finn', 'Gia', 'Hugo', 'Isla', 'Jonah', 'Kai', 'Lena', 'Milo', 'Nora', 'Owen', 'Priya', 'Quinn', 'Rosa', 'Sam', 'Tess', 'Uma', 'Vince', 'Wren', 'Xavi', 'Yara', 'Zane', 'Maya', 'Leo', 'Ruby', 'Theo'];
const LAST = ['Alder', 'Birch', 'Cedar', 'Dune', 'Ember', 'Flint', 'Granite', 'Hollow', 'Iron', 'Juniper', 'Knoll', 'Larch', 'Moss', 'North', 'Oak', 'Pine', 'Quarry', 'Ridge', 'Stone', 'Thorn', 'Upland', 'Vale', 'West', 'Yew'];
const TEAMS = [null, null, null, 'Dirt Church Racing', 'Loam Ranger Collective', 'Spoke & Mirror', 'Team Brake Late', 'Rust Belt Riders', 'Singletrack Syndicate', 'Granny Gear Gang'];
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function hashBytes(s) {
  return createHash('sha256').update(s).digest();
}

function demoRider(race, n) {
  const h = hashBytes(`${race.slug}#${n}`);
  const cats = race.categories.split(',');
  let code = 'SW-';
  for (let i = 0; i < 8; i++) code += CODE_ALPHABET[h[i] % CODE_ALPHABET.length];
  const first = FIRST[h[8] % FIRST.length];
  const last = LAST[h[9] % LAST.length];
  return {
    code,
    first,
    last,
    email: `demo.${race.slug}.${n}@example.com`,
    category: cats[h[10] % cats.length],
    team: TEAMS[h[11] % TEAMS.length],
    emergency: `${FIRST[h[12] % FIRST.length]} ${last} 555-01${String(h[13] % 100).padStart(2, '0')}`,
  };
}

// ---------- SQL ----------

function q(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  const s = String(v);
  // scripts/d1.mjs splits statements on ";" at line ends and tracks quotes, so
  // keep seed text free of semicolons and double quotes.
  if (/[;"]/.test(s)) throw new Error(`Seed text may not contain ; or ": ${s}`);
  return `'${s.replace(/'/g, "''")}'`;
}

const RACE_COLUMNS = [
  'slug', 'name', 'discipline', 'tagline', 'hero_image', 'start_date', 'start_time', 'registration_closes',
  'city', 'region', 'country', 'venue', 'distance_km', 'elevation_m', 'categories', 'entry_fee_cents', 'capacity',
  'organizer', 'website', 'description', 'course', 'schedule', 'fee_tiers', 'included',
];

export function buildSeedSql(races = RACES, photoKeys = null) {
  const out = [
    '-- Demo races and riders (all fictional). Generated by scripts/build-seed.mjs: edit that file, not this one.',
    '-- Safe to re-run: races are upserted by slug and demo registrations are skipped if present.',
    '',
  ];
  for (const race of races) {
    if (race.demo_riders > race.capacity) throw new Error(`${race.slug}: more demo riders than capacity`);
    if (photoKeys && race.hero_image && !photoKeys.has(race.hero_image)) throw new Error(`${race.slug}: unknown photo ${race.hero_image}`);
    const row = { country: 'US', website: null, ...race };
    out.push(
      `INSERT INTO races (${RACE_COLUMNS.join(', ')})`,
      `VALUES (${RACE_COLUMNS.map((c) => q(row[c])).join(', ')})`,
      `ON CONFLICT (slug) DO UPDATE SET ${RACE_COLUMNS.filter((c) => c !== 'slug').map((c) => `${c} = excluded.${c}`).join(', ')};`,
      '',
    );
    const riders = Array.from({ length: race.demo_riders }, (_, i) => demoRider(race, i + 1));
    for (let i = 0; i < riders.length; i += 100) {
      const chunk = riders.slice(i, i + 100);
      out.push(
        'INSERT OR IGNORE INTO registrations (race_id, confirmation_code, first_name, last_name, email, category, team, emergency_contact)',
        `SELECT (SELECT id FROM races WHERE slug = ${q(race.slug)}), column1, column2, column3, column4, column5, column6, column7 FROM (VALUES`,
        chunk.map((r) => `  (${[r.code, r.first, r.last, r.email, r.category, r.team, r.emergency].map(q).join(', ')})`).join(',\n'),
        ');',
        '',
      );
    }
  }
  return out.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const credits = JSON.parse(readFileSync(join(root, 'src/photo-credits.json'), 'utf8'));
  const sql = buildSeedSql(RACES, new Set(Object.keys(credits)));
  writeFileSync(join(root, 'seeds/races.sql'), sql);
  const riders = RACES.reduce((n, r) => n + r.demo_riders, 0);
  console.log(`Wrote seeds/races.sql: ${RACES.length} races, ${riders} demo registrations`);
}
