import { fighterAsset } from "../../config/brand";

export interface MutablePixelImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

function isDarkEdgeBackground(data: Uint8ClampedArray, pixelIndex: number) {
  const offset = pixelIndex * 4;
  const red = data[offset];
  const green = data[offset + 1];
  const blue = data[offset + 2];
  const alpha = data[offset + 3];

  if (alpha <= 16) return true;

  const maximum = Math.max(red, green, blue);
  const nearBlack = maximum <= 34;
  const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
  const darkNavy =
    luminance <= 74 &&
    maximum <= 112 &&
    blue >= red + 4 &&
    blue >= green + 2;

  return nearBlack || darkNavy;
}

export function blackCompositeEdgeBackground(image: MutablePixelImage) {
  const { data, width, height } = image;
  if (width <= 0 || height <= 0 || data.length !== width * height * 4) return image;

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  function enqueue(pixelIndex: number) {
    if (pixelIndex < 0 || pixelIndex >= visited.length || visited[pixelIndex]) return;
    visited[pixelIndex] = 1;
    if (!isDarkEdgeBackground(data, pixelIndex)) return;
    queue[tail] = pixelIndex;
    tail += 1;
  }

  for (let x = 0; x < width; x += 1) {
    enqueue(x);
    enqueue((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    enqueue(y * width);
    enqueue(y * width + width - 1);
  }

  while (head < tail) {
    const pixelIndex = queue[head];
    head += 1;
    const offset = pixelIndex * 4;
    data[offset] = 0;
    data[offset + 1] = 0;
    data[offset + 2] = 0;
    data[offset + 3] = 255;

    const x = pixelIndex % width;
    const y = Math.floor(pixelIndex / width);
    for (let yOffset = -1; yOffset <= 1; yOffset += 1) {
      for (let xOffset = -1; xOffset <= 1; xOffset += 1) {
        if (xOffset === 0 && yOffset === 0) continue;
        const nextX = x + xOffset;
        const nextY = y + yOffset;
        if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
        enqueue(nextY * width + nextX);
      }
    }
  }

  return image;
}

// Only reviewed, transparent headshots may bypass legacy edge processing.
const universalThumbnails = new Set([
  // Keep this review list independent of future Home source acquisitions.
  "alex-pantoja",
  "alex-pereira",
  "alexa-grasso",
  "alexander-volkanovski",
  "aljamain-sterling",
  "amanda-nunes",
  "anderson-silva",
  "anthony-pettis",
  "benson-henderson",
  "bilal-hasan",
  "bj-penn",
  "brandon-moreno",
  "brock-lesnar",
  "cain-velasquez",
  "carla-esparza",
  "chael-sonnen",
  "charles-oliveira",
  "chris-weidman",
  "chuck-liddell",
  "ciryl-gane",
  "conor-mcgregor",
  "cris-cyborg",
  "dan-henderson",
  "daniel-cormier",
  "deiveson-figueiredo",
  "demetrious-johnson",
  "diego-lopes",
  "dominick-cruz",
  "dricus-du-plessis",
  "dustin-poirier",
  "fabricio-werdum",
  "forrest-griffin",
  "francis-ngannou",
  "frankie-edgar",
  "georges-st-pierre",
  "glover-teixeira",
  "henry-cejudo",
  "holly-holm",
  "ilia-topuria",
  "islam-makhachev",
  "israel-adesanya",
  "jessica-andrade",
  "joanna-jedrzejczyk",
  "jon-jones",
  "jose-aldo",
  "joshua-van",
  "julianna-pena",
  "junior-dos-santos",
  "justin-gaethje",
  "kamaru-usman",
  "kayla-harrison",
  "khabib-nurmagomedov",
  "khamzat-chimaev",
  "leon-edwards",
  "lyoto-machida",
  "mackenzie-dern",
  "matt-hughes",
  "max-holloway",
  "merab-dvalishvili",
  "michael-bisping",
  "miesha-tate",
  "natalia-silva",
  "paddy-pimblett",
  "petr-yan",
  "quinton-jackson",
  "rafael-dos-anjos",
  "randy-couture",
  "rashad-evans",
  "robbie-lawler",
  "robert-whittaker",
  "ronda-rousey",
  "rose-namajunas",
  "royce-gracie",
  "sean-omalley",
  "sean-strickland",
  "shogun-rua",
  "stipe-miocic",
  "tito-ortiz",
  "tj-dillashaw",
  "tom-aspinall",
  "tony-ferguson",
  "tyron-woodley",
  "valentina-shevchenko",
  "vitor-belfort",
  "zhang-weili",
  // PR 5 — reviewed native crops
  "abubakar-vagaev",
  "al-iaquinta",
  "alberto-montes",
  "aleksandar-rakic",
  "alex-perez",
  "alexander-gustafsson",
  "alexia-thainara",
  "alexis-dufresne",
  "alice-pereira",
  "alistair-overeem",
  "amanda-lemos",
  "andrei-arlovski",
  "angela-hill",
  "anthony-hernandez",
  "anthony-johnson",
  "anthony-smith",
  "anthony-wint",
  "antonio-rodrigo-nogueira",
  "antonio-silva",
  "aoriqileng",
  "artem-lobov",
  "axel-sola",
  "bec-rawlings",
  "belal-muhammad",
  "ben-askren",
  "ben-rothwell",
  "benoit-saint-denis",
  "bethe-correia",
  "billy-quarantillo",
  "billy-ray-goff",
  "bo-nickal",
  "bogdan-guskov",
  "brad-tavares",
  "brandon-royval",
  "brendan-schaub",
  "brian-ortega",
  "calvin-kattar",
  "carli-judice",
  "carlos-condit",
  "cat-zingano",
  "chan-sung-jung",
  "chase-hooper",
  "chase-sherman",
  "chidi-njokuani",
  "chris-leben",
  "chris-lytle",
  "christian-leroy-duncan",
  "claudia-gadelha",
  "clay-guida",
  "cm-punk",
  "cody-durden",
  "cody-garbrandt",
  "cody-pfister",
  "colby-covington",
  "cole-miller",
  "cory-sandhagen",
  "cub-swanson",
  "curtis-blaydes",
  "cynthia-calvillo",
  "damian-rzepecki",
  "dan-hardy",
  "dan-hooker",
  "dan-ige",
  "daniel-rodriguez",
  "daniil-donchenko",
  "danny-castillo",
  "daron-cruickshank",
  "darren-elkins",
  "darren-till",
  "demian-maia",
  "denise-gomes",
  "derek-brunson",
  "derrick-lewis",
  "diego-ferreira",
  "diego-sanchez",
  "donald-cerrone",
  "donte-johnson",
  "dusko-todorovic",
  "dustin-stoltzfus",
  "edmen-shahbazyan",
  "edson-barboza",
  "eduardo-chapolin",
  "efrain-escudero",
  "eric-mcconico",
  "esteban-ribovics",
  "farman-hasanov",
  "fatima-kline",
  "felice-herrig",
  "frank-camacho",
  "frank-mir",
  "gable-steveson",
  "gabriel-gonzaga",
  "germaine-de-randamie",
  "gilbert-burns",
  "gilbert-melendez",
  "gilbert-urbina",
  "gillian-robertson",
  "gleison-tibau",
  "gray-maynard",
  "greg-hardy",
  "gregory-rodrigues",
  "guilherme-pat",
  "hannah-cifers",
  "ian-machado-garry",
  "irene-aldana",
  "islam-dulatov",
  "ismael-bonfim",
  "jacobe-smith",
  "jairzinho-rozenstruik",
  "jake-shields",
  "jalin-turner",
  "james-vick",
  "jan-blachowicz",
  "jared-cannonier",
  "jared-vanderaa",
  "jeisla-chaves",
  "jeremy-stephens",
  "jessamyn-duke",
  "jessica-eye",
  "jim-miller",
  "joe-lauzon",
  "joe-stevenson",
  "joel-alvarez",
  "johnny-walker",
  "jon-fitch",
  "jorge-masvidal",
  "joseph-benavidez",
  "josh-barnett",
  "josh-emmett",
  "josh-koscheck",
  "joshua-culibao",
  "junior-tafa",
  "justin-jaynes",
  "kai-asakura",
  "karolina-kowalkiewicz",
  "katlyn-chookagian",
  "kaue-fernandes",
  "ken-shamrock",
  "kennedy-nzechukwu",
  "kenny-florian",
  "kevin-holland",
  "kevin-lee",
  "khalil-rountree-jr",
  "kimbo-slice",
  "king-green",
  "kris-moutinho",
  "lauren-murphy",
  "levi-rodrigues-jr",
  "liu-ce",
  "luana-santos",
  "mac-danzig",
  "magomed-ankalaev",
  "magomed-zaynukov",
  "manon-fiorot",
  "mansur-abdul-malik",
  "marcin-held",
  "marcin-tybura",
  "mario-bautista",
  "mark-hunt",
  "marlon-moraes",
  "marlon-vera",
  "marquel-mederos",
  "marvin-vettori",
  "mason-jones",
  "mateusz-gamrot",
  "matt-brown",
  "matt-mitrione",
  "matt-serra",
  "maycee-barber",
  "megan-anderson",
  "melvin-guillard",
  "michael-chandler",
  "michael-johnson",
  "michel-pereira",
  "michelle-waterson",
  "mike-jackson",
  "mike-perry",
  "milos-janicic",
  "mitch-ramirez",
  "molly-mccann",
  "nate-diaz",
  "navajo-stirling",
  "neil-magny",
  "nick-diaz",
  "nik-lentz",
  "nilson-rojas",
  "noah-gugnon",
  "ode-osbourne",
  "ovince-saint-preux",
  "paige-vanzant",
  "patrick-cummins",
  "paulo-costa",
  "pearl-gonzalez",
  "quillan-salkilld",
  "rachael-ostovich",
  "rafael-fiziev",
  "rafaello-oliveira",
  "ramsey-nijem",
  "randa-markos",
  "raphael-assuncao",
  "raul-rosas-jr",
  "reinier-de-ridder",
  "rob-font",
  "robert-valentin",
  "roman-dolidze",
  "rory-macdonald",
  "roy-nelson",
  "ryan-bader",
  "sage-northcutt",
  "sam-alvey",
  "sam-stout",
  "sara-mcmann",
  "saygid-izagakhmaev",
  "sean-sherk",
  "serghei-spivac",
  "shamil-gaziev",
  "shane-carwin",
  "song-yadong",
  "stefan-struve",
  "stephen-thompson",
  "steve-erceg",
  "steven-asplund",
  "sumudaerji",
  "tabatha-ricci",
  "tai-tuivasa",
  "tatiana-suarez",
  "tecia-torres",
  "terrance-chatman",
  "terrance-mckinney",
  "thiago-alves",
  "thiago-santos",
  "thibault-gouti",
  "tom-nolan",
  "tommy-mcmillen",
  "tony-kelley",
  "travis-browne",
  "tresean-gore",
  "ty-miller",
  "tyrell-fortune",
  "umar-nurmagomedov",
  "uriah-hall",
  "urijah-faber",
  "uros-medic",
  "vicente-luque",
  "virna-jandiroba",
  "vitor-petrino",
  "vlasto-cepo",
  "volkan-oezdemir",
  "walt-harris",
  "wanderlei-silva",
  "wellington-turman",
  "yadier-del-valle",
  "yair-rodriguez",
  "yan-xiaonan",
  "yana-santos",
  "yoel-romero",
].map(slug => fighterAsset(slug, "thumb")));

export function isUniversalThumbnail(src: string) {
  return !!src && universalThumbnails.has(src.split(/[?#]/, 1)[0]);
}
