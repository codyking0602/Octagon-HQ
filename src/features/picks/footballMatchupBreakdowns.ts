import type { PickBout, PickEvent, PickWatchMoment } from "./picksModel";
import { FOOTBALL_OCTOBER_13_FEATURED } from "./footballWeekOct13Featured";

export interface FootballMatchupTeam {
  name: string;
  aliases: string[];
  rank?: number | null;
  record?: string;
  sportsReferenceUrl?: string;
  logoUrl?: string;
  themeColor?: string;
}

export interface FootballMatchupRichTextPart {
  text: string;
  href?: string;
  emphasis?: boolean;
}

export interface FootballMatchupCompactThing {
  title: string;
  body: FootballMatchupRichTextPart[];
}

export interface FootballMatchupCompactContent {
  leagueLabel?: "CFB" | "NFL";
  rankingSource?: "AP" | "CFP";
  setup: FootballMatchupRichTextPart[];
  things: [FootballMatchupCompactThing, FootballMatchupCompactThing, FootballMatchupCompactThing];
  bottomLine: FootballMatchupRichTextPart[];
}

export interface FootballMatchupKeyBattle {
  title: string;
  body: string;
  edge: string;
}

export interface FootballMatchupPathToWin {
  team: string;
  body: string;
}

export interface FootballMatchupPlayer {
  name: string;
  position: string;
  body: string;
}

export interface FootballMatchupPlayers {
  team: string;
  players: FootballMatchupPlayer[];
}

export interface FootballMatchupUnitEdge {
  title: string;
  edge: string;
  body: string;
}

export interface FootballMatchupBreakdown {
  id: string;
  title: string;
  venue: string;
  kickoffAt?: string;
  headerAssetPath?: string;
  teams: [FootballMatchupTeam, FootballMatchupTeam];
  eventBindings?: Array<[FootballMatchupTeam, FootballMatchupTeam]>;
  compact?: FootballMatchupCompactContent;
  setup?: string[];
  keyMatchups?: FootballMatchupKeyBattle[];
  pathsToWin?: [FootballMatchupPathToWin, FootballMatchupPathToWin];
  playersToWatch?: [FootballMatchupPlayers, FootballMatchupPlayers];
  unitEdges?: [FootballMatchupUnitEdge, FootballMatchupUnitEdge];
  videos?: PickWatchMoment[];
}

export const FOOTBALL_MATCHUP_BREAKDOWNS: FootballMatchupBreakdown[] = [
  {
    id: "2026-lsu-clemson",
    title: "LSU vs. Clemson",
    venue: "Tiger Stadium · Baton Rouge",
    teams: [
      { name: "LSU", aliases: ["lsu", "lsu-tigers", "louisiana-state", "louisiana-state-tigers"] },
      { name: "Clemson", aliases: ["clemson", "clemson-tigers"] },
    ],
    setup: [
      "A year after LSU went into Clemson and won 17–10, the rematch shifts to Baton Rouge — but both offenses look dramatically different.",
      "Lane Kiffin makes his LSU debut with Arizona State transfer Sam Leavitt, while Clemson turns to Christopher Vizzina and reunites Dabo Swinney with offensive coordinator Chad Morris. LSU owns the higher ceiling on paper; Clemson’s best route is making the game uncomfortable before the rebuilt LSU offense settles in.",
    ],
    keyMatchups: [
      {
        title: "Clemson’s OL vs. LSU’s pressure",
        body: "This is the pressure point of the game. Clemson enters with major experience questions up front, while LSU returns a defense built to speed quarterbacks up. If Blake Baker can consistently move Vizzina off his first read, Clemson will spend the night fighting uphill on obvious passing downs.",
        edge: "LSU",
      },
      {
        title: "Sam Leavitt + Lane Kiffin vs. Clemson’s pass rush",
        body: "LSU’s offense is new, but the fit makes sense. Kiffin can lean on RPOs, quick throws and abbreviated drops while Leavitt’s mobility gives the Tigers answers when structure breaks down. Clemson has to create pressure without selling out, or LSU will dictate the terms of the game.",
        edge: "LSU",
      },
      {
        title: "Clemson’s receivers vs. LSU’s corners",
        body: "Bryant Wesco Jr. and T.J. Moore give Clemson the explosive element it needs. LSU can counter with a talented corner group led by DJ Pickett and PJ Woodland. Clemson probably needs multiple chunk plays here rather than asking Vizzina to string together long drives against LSU’s pressure.",
        edge: "Even",
      },
    ],
    pathsToWin: [
      {
        team: "LSU",
        body: "Keep Leavitt out of difficult third downs, let Kiffin manufacture easy completions and make Clemson prove it can sustain drives against LSU’s front. LSU has the deeper margin for error; the biggest mistake would be gifting Clemson short fields and momentum.",
      },
      {
        team: "Clemson",
        body: "Turn it into a four-quarter grind. Clemson needs the defense to disrupt LSU’s timing early, steal a possession and hit Wesco or Moore for explosives when LSU pressures. Vizzina does not need to dominate — he needs protection long enough to punish aggressive coverage a few times.",
      },
    ],
    playersToWatch: [
      {
        team: "LSU",
        players: [
          { name: "Sam Leavitt", position: "QB", body: "The first look at Kiffin’s new offense. His mobility and quick decision-making are a natural fit for the system." },
          { name: "Trey’Dez Green", position: "TE", body: "A 6'7\" matchup problem who gives LSU an easy answer in the red zone and against isolated coverage." },
          { name: "Whit Weeks", position: "LB", body: "The tone-setter in the middle of a defense that should be aggressive against Clemson’s inexperienced protection." },
        ],
      },
      {
        team: "Clemson",
        players: [
          { name: "Christopher Vizzina", position: "QB", body: "The talent is real; the question is whether he can stay composed when LSU forces him off schedule in Baton Rouge." },
          { name: "Bryant Wesco Jr.", position: "WR", body: "Clemson’s best field-stretcher and the player most capable of flipping the game with one snap." },
          { name: "T.J. Moore", position: "WR", body: "Another vertical threat who already showed chemistry with Vizzina and can punish LSU if the Tigers overcommit to pressure." },
        ],
      },
    ],
    unitEdges: [
      {
        title: "LSU OFFENSE vs. CLEMSON DEFENSE",
        edge: "LSU",
        body: "There are real unknowns with a new quarterback, staff and rebuilt line, but Kiffin’s quick-game structure and Leavitt’s fit give LSU more answers than Clemson’s front currently presents.",
      },
      {
        title: "CLEMSON OFFENSE vs. LSU DEFENSE",
        edge: "LSU — CLEAR",
        body: "A first-year starting quarterback and inexperienced offensive line facing a defense designed to create pressure is the larger matchup advantage in this game.",
      },
    ],
  },
  {
    id: "2026-louisville-ole-miss",
    title: "Louisville vs. Ole Miss",
    venue: "Nissan Stadium · Nashville",
    teams: [
      { name: "Louisville", aliases: ["louisville", "louisville-cardinals"] },
      { name: "Ole Miss", aliases: ["ole-miss", "ole-miss-rebels", "mississippi", "mississippi-rebels"] },
    ],
    setup: [
      "Ole Miss opens Pete Golding’s first full season as head coach after a 13-win CFP semifinal run, and the offense still has proven stars to build around in Trinidad Chambliss and Kewan Lacy.",
      "Louisville is coming off a 9–4 season with a defense that allowed only 303.1 yards per game, but its biggest variable is at quarterback: Ohio State transfer Lincoln Kienholz takes over Jeff Brohm’s offense with very little meaningful college passing experience. At a neutral site in Nashville, that contrast makes this a much more interesting opener than the rankings alone suggest.",
    ],
    keyMatchups: [
      {
        title: "Isaac Brown vs. the Ole Miss front",
        body: "Louisville’s cleanest path starts with Brown. He ran for 884 yards in only nine games last season and averaged 8.8 yards per carry. If he is creating explosives on early downs, Brohm can keep Kienholz out of obvious passing situations and shrink the game. Ole Miss has rebuilt pieces up front, but it also has enough depth to make Louisville earn those yards repeatedly.",
        edge: "Even",
      },
      {
        title: "Lincoln Kienholz vs. Ole Miss pressure",
        body: "Kienholz arrives from Ohio State after throwing only 14 passes in 2025. Brohm is excellent at building quarterback-friendly answers, but this is a difficult first assignment against an athletic SEC defense. Ole Miss wants to stop Brown early, create third-and-long and make Kienholz prove he can beat pressure from the pocket.",
        edge: "Ole Miss",
      },
      {
        title: "Chambliss + Lacy vs. Louisville’s defense",
        body: "This is strength on strength. Louisville allowed just 21.2 points and 4.7 yards per play last season, while Ole Miss returns a quarterback who threw for 3,937 yards with only three interceptions and a back who ran for 1,567 yards and 24 touchdowns. Clev Lubin and the Cardinals’ front have to disrupt timing before those two can put Ole Miss on schedule.",
        edge: "Ole Miss",
      },
    ],
    pathsToWin: [
      {
        team: "Louisville",
        body: "Make Isaac Brown the center of the game, stay ahead of the chains and let Brohm protect Kienholz with movement, play action and defined reads. Defensively, Louisville needs Clev Lubin and the front to create negative plays without opening easy explosives for Chambliss.",
      },
      {
        team: "Ole Miss",
        body: "Force Louisville into a quarterback game. If Ole Miss contains Brown on first and second down, the matchup tilts toward its defense. Offensively, lean on the proven Chambliss-Lacy combination, stay patient against Louisville’s disciplined defense and make the Cardinals defend the full width of the field.",
      },
    ],
    playersToWatch: [
      {
        team: "Louisville",
        players: [
          { name: "Lincoln Kienholz", position: "QB", body: "The new starter has the tools, but this is his first chance to show he can run Brohm’s offense against top-level pressure for four quarters." },
          { name: "Isaac Brown", position: "RB", body: "The engine of Louisville’s upset path. His explosiveness can change the math of the game before Ole Miss gets Kienholz into passing situations." },
          { name: "Clev Lubin", position: "DE", body: "The All-ACC edge defender produced 8.5 sacks and three forced fumbles last season. Louisville needs him affecting Chambliss without constant blitz help." },
        ],
      },
      {
        team: "Ole Miss",
        players: [
          { name: "Trinidad Chambliss", position: "QB", body: "He returns after throwing for 3,937 yards, 22 touchdowns and only three interceptions during Ole Miss’ breakthrough 2025 season." },
          { name: "Kewan Lacy", position: "RB", body: "One of the most productive backs in the country last year: 1,567 rushing yards and 24 touchdowns. Louisville cannot let him control early downs." },
          { name: "Suntarine Perkins", position: "LB", body: "A centerpiece of an Ole Miss defense that will be built around speed, pressure and forcing a new Louisville quarterback to make fast decisions." },
        ],
      },
    ],
    unitEdges: [
      {
        title: "OLE MISS OFFENSE vs. LOUISVILLE DEFENSE",
        edge: "OLE MISS",
        body: "Louisville’s defense is good enough to make this difficult, but Chambliss and Lacy give Ole Miss proven high-end production at the two positions most capable of controlling the game.",
      },
      {
        title: "LOUISVILLE OFFENSE vs. OLE MISS DEFENSE",
        edge: "OLE MISS",
        body: "Brown gives Louisville a real weapon, but the quarterback uncertainty matters. Until Kienholz proves he can punish Ole Miss for loading up against the run, the Rebels own the more trustworthy side of this matchup.",
      },
    ],
  },
  {
    id: "2026-texas-ohio-state",
    title: "Texas vs. Ohio State",
    venue: "DKR-Texas Memorial Stadium · Austin",
    teams: [
      { name: "Texas", aliases: ["texas", "texas-longhorns"] },
      { name: "Ohio State", aliases: ["ohio-state", "ohio-state-buckeyes"] },
    ],
    setup: [
      "For the third straight season, Texas and Ohio State meet with the national-title picture already in the background. Ohio State has won the last two, including last season’s 14–7 opener in Columbus, and now the rematch comes to Austin with both teams bringing much more experienced quarterbacks into the fight.",
      "The Week 1 tune-ups could not have looked much cleaner: Ohio State beat Ball State 56–3 behind 320 yards and three passing touchdowns from Julian Sayin, while Texas beat Texas State 59–7 as Arch Manning threw for 305 yards and four scores. The separator here is less about raw talent than which team can keep its quarterback on schedule when the opposing front finally creates real stress.",
    ],
    keyMatchups: [
      {
        title: "Jeremiah Smith vs. Texas’ coverage plan",
        body: "Smith needed only one half against Ball State to post eight catches, 151 yards and two touchdowns. Texas has enough talent to avoid simply living in double coverage, but every snap spent tilting a safety toward Smith changes the spacing for Sayin everywhere else. The Longhorns have to make Ohio State earn explosives rather than letting Smith dictate the shell before the snap.",
        edge: "Ohio State",
      },
      {
        title: "Texas’ protection vs. Ohio State’s front",
        body: "Texas rotated Dylan Sikorski and Laurence Seymore at left guard in the opener, and neither allowed a pressure, but Ohio State is a completely different test. Kenyatta Jackson Jr., Eddrick Houston and the Buckeyes’ rotating front can attack protections from multiple alignments. If Manning is consistently forced off his launch point, Texas loses the rhythm that made the opener look easy.",
        edge: "Even",
      },
      {
        title: "Ohio State’s run game vs. Texas’ front seven",
        body: "The Buckeyes finished with big rushing numbers against Ball State, but much of the damage came after a quiet first half and on two long second-half runs. Texas can counter with Colin Simmons, Rasheem Biles and a front that created negative plays and three takeaways in Week 1. Ohio State does not need to dominate the ground game, but it cannot become a one-dimensional Sayin-to-Smith offense.",
        edge: "Texas",
      },
    ],
    pathsToWin: [
      {
        team: "Texas",
        body: "Protect Manning well enough to keep the full Sarkisian menu available, stay balanced with Hollywood Smothers and make Ohio State defend Ryan Wingo and Cam Coleman across the field instead of squeezing every snap toward the box. Defensively, Texas has to affect Sayin with four and force the Buckeyes to finish long drives without giving Smith free access to explosives.",
      },
      {
        team: "Ohio State",
        body: "Make Texas prove its protection for four quarters. If the Buckeyes can create second-and-long and third-and-long without excessive blitzing, the secondary can play from leverage instead of reacting to Sarkisian’s motion. Offensively, feed Smith without forcing the ball, get Bo Jackson involved early and make Texas pay whenever it rotates extra help outside.",
      },
    ],
    playersToWatch: [
      {
        team: "Texas",
        players: [
          { name: "Arch Manning", position: "QB", body: "He gets another shot at the defense that held him to 170 passing yards in last season’s opener, this time after starting 2026 with 305 yards and four touchdowns." },
          { name: "Ryan Wingo", position: "WR", body: "Seven catches for 121 yards and a touchdown in Week 1. His ability to win outside keeps Ohio State from compressing the field around Manning." },
          { name: "Colin Simmons", position: "EDGE", body: "Texas’ premier edge threat is central to the plan against Sayin. The Longhorns need him creating pressure without forcing the secondary to live behind heavy blitz rates." },
        ],
      },
      {
        team: "Ohio State",
        players: [
          { name: "Julian Sayin", position: "QB", body: "He was sharp in the opener and is far more experienced than the quarterback who managed last year’s 14–7 win over Texas. Austin is the first real stress test of that growth." },
          { name: "Jeremiah Smith", position: "WR", body: "The most dangerous individual matchup on the field. Texas has contained his raw production in the previous meetings, but one missed leverage call can change the game." },
          { name: "Kenyatta Jackson Jr.", position: "DE", body: "Ohio State’s veteran edge defender is the player most capable of turning Texas’ protection questions into lost downs and speeding Manning up." },
        ],
      },
    ],
    unitEdges: [
      {
        title: "TEXAS OFFENSE vs. OHIO STATE DEFENSE",
        edge: "EVEN",
        body: "Manning has more answers and a deeper receiving group than he did a year ago, but Ohio State still has the front and coverage talent to force Texas to execute through long possessions rather than living on easy explosives.",
      },
      {
        title: "OHIO STATE OFFENSE vs. TEXAS DEFENSE",
        edge: "OHIO STATE — SLIGHT",
        body: "Texas has enough speed to challenge the Buckeyes everywhere, but Sayin’s efficiency plus Smith’s ability to distort coverage gives Ohio State the one matchup that can force the defense to compromise before the ball is snapped.",
      },
    ],
  },
  {
    id: "2026-cowboys-giants",
    title: "Cowboys vs. Giants",
    venue: "MetLife Stadium · East Rutherford",
    teams: [
      { name: "Dallas Cowboys", aliases: ["dallas", "dallas-cowboys", "cowboys"] },
      { name: "New York Giants", aliases: ["new-york-giants", "ny-giants", "giants"] },
    ],
    setup: [
      "The NFC East opens under the Sunday-night lights with John Harbaugh making his Giants debut and Jaxson Dart beginning his second season as New York’s quarterback. The teams split last year’s series, and the Giants closed 2025 by beating Dallas 34–17 at MetLife with Dart accounting for 262 total yards and two passing touchdowns.",
      "Dallas enters with the more established passing-game core in Dak Prescott, CeeDee Lamb and George Pickens, but the matchup changed when All-Pro left guard Tyler Smith was ruled out for the opening stretch after thumb surgery. That puts the Cowboys’ biggest uncertainty directly across from the Giants’ biggest strength: a pressure group built around Brian Burns, Abdul Carter and Kayvon Thibodeaux.",
    ],
    keyMatchups: [
      {
        title: "Giants’ pass rush vs. Dallas’ protection",
        body: "This is the matchup New York has to own. T.J. Bass steps in for Tyler Smith while Burns, Carter and Thibodeaux can attack from enough alignments to make protection communication matter as much as individual blocking. Dallas can help with tempo, quick game and chips, but if New York gets home with four, the rest of the defensive plan becomes much easier.",
        edge: "Giants",
      },
      {
        title: "CeeDee Lamb + George Pickens vs. the Giants’ secondary",
        body: "New York upgraded the back end with Greg Newsome II and still has Deonte Banks, Paulson Adebo, Dru Phillips and a veteran safety group. That is real depth, but Dallas can force uncomfortable choices by moving Lamb inside and outside while Pickens stresses the boundary. The Giants cannot let their pass rush become an excuse for isolated coverage losses downfield.",
        edge: "Dallas — slight",
      },
      {
        title: "Jaxson Dart vs. Christian Parker’s new defense",
        body: "Dart’s movement is the variable Dallas cannot treat like a normal dropback offense. Parker’s new defense is more multiple, and the Cowboys rebuilt the middle around Quinnen Williams and Kenny Clark while adding Von Miller outside. The goal is to compress the pocket without opening escape lanes that turn third-and-long into first downs.",
        edge: "Dallas — slight",
      },
    ],
    pathsToWin: [
      {
        team: "Dallas Cowboys",
        body: "Protect Prescott with structure rather than asking the reshuffled line to survive endless true pass sets. Get Lamb and Pickens touches before the rush can arrive, make the Giants tackle in space and force Dart to play from obvious passing downs. Defensively, Dallas needs its veteran front to keep Dart contained instead of chasing sacks past the quarterback.",
      },
      {
        team: "New York Giants",
        body: "Make the Tyler Smith absence the center of the game. If the Giants can pressure Prescott with four, they can keep extra bodies in coverage and shrink the explosive windows for Lamb and Pickens. Offensively, Harbaugh needs movement, play action and Dart’s legs to keep Dallas from teeing off, with Malik Nabers becoming the field-tilter if his return-to-play workload allows it.",
      },
    ],
    playersToWatch: [
      {
        team: "Dallas Cowboys",
        players: [
          { name: "Dak Prescott", position: "QB", body: "The Giants’ front is designed to make him speed up. Dallas needs Prescott controlling protections and getting the ball to his matchup winners before pressure changes the down." },
          { name: "CeeDee Lamb", position: "WR", body: "The cleanest Dallas advantage is still moving Lamb around until New York reveals how it plans to match him. His alignment can dictate the coverage before Prescott ever takes the snap." },
          { name: "Quinnen Williams", position: "DT", body: "A centerpiece of Dallas’ rebuilt defense. His ability to collapse the pocket from the middle is the best way to disrupt Dart without creating easy scramble lanes off the edge." },
        ],
      },
      {
        team: "New York Giants",
        players: [
          { name: "Jaxson Dart", position: "QB", body: "He finished last season by beating Dallas at MetLife. Now the challenge is doing it against a substantially reworked defense while operating Harbaugh’s offense in a real regular-season game for the first time." },
          { name: "Malik Nabers", position: "WR", body: "His workload has been managed during the return from his knee injury, but if he is available at full speed he is the Giants’ best answer for creating explosives without asking Dart to hold the ball." },
          { name: "Abdul Carter", position: "OLB", body: "Dallas cannot devote every protection answer to Brian Burns. Carter’s burst gives New York another way to attack the reshuffled Cowboys line and force Prescott off his preferred timing." },
        ],
      },
    ],
    unitEdges: [
      {
        title: "DALLAS OFFENSE vs. GIANTS DEFENSE",
        edge: "DALLAS — SLIGHT",
        body: "New York’s pass rush is good enough to wreck the matchup, especially without Tyler Smith, but Prescott throwing to Lamb and Pickens gives Dallas the more proven answers if the protection can survive long enough to use them.",
      },
      {
        title: "GIANTS OFFENSE vs. DALLAS DEFENSE",
        edge: "DALLAS",
        body: "Dart’s legs and Nabers’ explosiveness can stress the new scheme, but Dallas has the more proven front-line talent with Williams, Clark and Miller. The Giants need to create easy early-down offense before that group can dictate the game.",
      },
    ],
  },

  {
    id: "2026-lsu-ole-miss",
    title: "LSU vs. Ole Miss",
    venue: "Vaught-Hemingway Stadium · Oxford",
    teams: [
      { name: "LSU", aliases: ["lsu", "lsu-tigers", "louisiana-state", "louisiana-state-tigers"] },
      { name: "Ole Miss", aliases: ["ole-miss", "ole-miss-rebels", "mississippi", "mississippi-rebels"] },
    ],
    setup: [
      "Lane Kiffin’s return to Oxford is the story before the ball is even kicked. He spent six seasons turning Ole Miss into a national contender, left for LSU, and now comes back to Vaught-Hemingway wearing purple and gold. There won’t be much warmth waiting for him. This is Ole Miss’ first chance to take a shot at its former coach, and Kiffin gets to walk back into the stadium he used to own with a top-10 LSU team on the opposite sideline.",
      "The matchup has plenty of substance beyond the emotion. LSU is averaging 48.0 points and 586.0 yards per game, while its defense has already produced 10 sacks and 17 tackles for loss. Ole Miss has explosive-play threats in Trinidad Chambliss and Deuce Alexander and should have one of the most charged home crowds of the season behind it. The question is whether the Rebels can turn that energy into early pressure, or whether LSU can absorb the opening punch and make the game about execution instead of emotion.",
    ],
    keyMatchups: [
      {
        title: "Sam Leavitt's ball security vs. Ole Miss' back end",
        body: "Leavitt has been the engine of LSU's offense, but Louisiana Tech also intercepted him three times in the first half before LSU pulled away. Oxford is a much harsher place to survive that kind of turnover stretch. Ole Miss needs to disguise enough coverage to make Leavitt hold the ball and give its rush time to affect the pocket.",
        edge: "Even",
      },
      {
        title: "Trinidad Chambliss + Deuce Alexander vs. LSU's secondary",
        body: "Chambliss opened the season with 336 passing yards and three touchdowns against Louisville, with Alexander supplying 159 yards and two long scores. LSU's answer is pressure: the Tigers have 10 sacks through two games and have consistently forced quarterbacks to speed up. Ole Miss needs explosives without turning every possession into a long protection test.",
        edge: "Even",
      },
      {
        title: "LSU's run game + Trey'Dez Green vs. Ole Miss' front",
        body: "LSU already has 456 rushing yards and eight rushing touchdowns, which gives Lane Kiffin a way to keep Leavitt out of obvious passing downs. Green adds the middle-of-the-field matchup that punishes linebackers for stepping downhill. Ole Miss has to win early downs without creating easy play-action windows behind them.",
        edge: "LSU",
      },
    ],
    pathsToWin: [
      {
        team: "LSU",
        body: "Keep Leavitt on schedule, lean on the run game and avoid the turnover sequence that made the Louisiana Tech game uncomfortable. Defensively, compress Chambliss before Alexander can uncover downfield and make Ole Miss sustain drives instead of living on explosives.",
      },
      {
        team: "Ole Miss",
        body: "Win the turnover margin and make LSU play from third-and-long. Offensively, use Chambliss' movement and Deuce Alexander's vertical ability to punish LSU before the pass rush arrives, while Kewan Lacy gives the Rebels enough balance to keep the Tigers from teeing off.",
      },
    ],
    playersToWatch: [
      {
        team: "LSU",
        players: [
          { name: "Sam Leavitt", position: "QB", body: "He has 574 passing yards and nine total touchdowns through two games, but his response to the three-interception first half against Louisiana Tech is the part Ole Miss will test." },
          { name: "Trey'Dez Green", position: "TE", body: "LSU's leading receiver through two games at 162 yards. His size and middle-of-the-field value give Leavitt a high-percentage answer when Ole Miss brings pressure." },
          { name: "TJ Dottery", position: "LB", body: "LSU's early tackles leader sits at the center of a defense that has allowed only 221.5 yards per game and has been consistently disruptive behind the line." },
        ],
      },
      {
        team: "Ole Miss",
        players: [
          { name: "Trinidad Chambliss", position: "QB", body: "He has already shown he can carry the offense through the air, and LSU's pressure will force him to create without giving the Tigers easy negative plays." },
          { name: "Deuce Alexander", position: "WR", body: "Thirteen catches for 235 yards through two games. He is the Rebel most capable of flipping field position with one downfield win." },
          { name: "Jaylon Braxton", position: "CB", body: "The veteran corner is a key piece of the Ole Miss plan against an LSU offense that can attack with both size and speed. His ability to hold up outside gives the Rebels more freedom to pressure Leavitt." },
        ],
      },
    ],
    unitEdges: [
      {
        title: "LSU OFFENSE vs. OLE MISS DEFENSE",
        edge: "LSU — SLIGHT",
        body: "LSU's balance is the separator: the Tigers can run, create quarterback movement and attack the middle with Green. Ole Miss can absolutely change the matchup with takeaways, but LSU has more ways to stay on schedule.",
      },
      {
        title: "OLE MISS OFFENSE vs. LSU DEFENSE",
        edge: "LSU — SLIGHT",
        body: "Chambliss and Alexander give Ole Miss real explosive-play answers, but LSU's combination of pressure production and early-down defense makes the Rebels prove they can protect long enough to use them.",
      },
    ],
  },
  {
    id: "2026-bills-lions",
    title: "Bills vs. Lions",
    venue: "Highmark Stadium · Orchard Park",
    teams: [
      { name: "Buffalo Bills", aliases: ["buffalo", "buffalo-bills", "bills"] },
      { name: "Detroit Lions", aliases: ["detroit", "detroit-lions", "lions"] },
    ],
    setup: [
      "Buffalo opens the new Highmark Stadium on Thursday night with both teams 1–0. The Bills arrive after Josh Allen accounted for four touchdowns in a 36–31 win at Houston, while Detroit survived New Orleans 31–30 in overtime.",
      "The short week puts two very different stress points in the spotlight. Buffalo wants Allen spreading the field to DJ Moore and Dalton Kincaid, while Detroit can make the game run through Jahmyr Gibbs after his 186 scrimmage-yard opener. The defense that tackles better in space and creates pressure without losing rush-lane discipline will control the matchup.",
    ],
    keyMatchups: [
      {
        title: "Josh Allen vs. Detroit's rush lanes",
        body: "Detroit has enough front talent to make protection difficult, but simply getting pressure is not enough against Allen. Aidan Hutchinson and the Lions have to squeeze the pocket without creating escape lanes that turn broken plays into explosives. Buffalo can make that even harder with quick game and Allen's designed movement.",
        edge: "Bills — slight",
      },
      {
        title: "Jahmyr Gibbs vs. Buffalo's second level",
        body: "Gibbs carried 29 times for 156 yards and two touchdowns in Week 1, then added five catches. Buffalo cannot treat him as only a run-game problem because his receiving usage can pull linebackers out of structure and create space elsewhere. The Bills need clean fits and gang tackling before Gibbs gets into open grass.",
        edge: "Lions — slight",
      },
      {
        title: "Detroit's pass game vs. Buffalo's secondary",
        body: "Houston threw for 274 yards and two touchdowns against Buffalo, while Detroit still has Amon-Ra St. Brown, Jameson Williams and Sam LaPorta around Jared Goff. The Bills' best answer is making Goff hold the ball long enough for Greg Rousseau and the front to arrive rather than asking the secondary to survive extended coverage.",
        edge: "Lions — slight",
      },
    ],
    pathsToWin: [
      {
        team: "Buffalo Bills",
        body: "Let Allen dictate the game with tempo, movement and matchup hunting instead of living in long-developing protection. Defensively, rally multiple bodies to Gibbs, keep Goff out of play-action rhythm and make Detroit string together long drives without free explosives.",
      },
      {
        team: "Detroit Lions",
        body: "Make Gibbs the foundation, stay ahead of the chains and use play action to attack Buffalo's secondary. On defense, rush Allen with discipline rather than chasing sacks, force Buffalo to earn third downs and keep his scramble game from becoming the answer whenever the first read is covered.",
      },
    ],
    playersToWatch: [
      {
        team: "Buffalo Bills",
        players: [
          { name: "Josh Allen", position: "QB", body: "He opened 2026 with 334 passing yards, two passing touchdowns and two rushing scores. Detroit has to defend the play after the play without giving him easy escape lanes." },
          { name: "DJ Moore", position: "WR", body: "Five catches for 100 yards and a touchdown in his Bills debut. His ability to win at multiple levels gives Allen another matchup piece Detroit has to account for outside the pocket." },
          { name: "Greg Rousseau", position: "EDGE", body: "Two sacks and two forced fumbles in Week 1, including the strip sack that sealed the game. Buffalo needs him affecting Goff before Detroit's route combinations fully develop." },
        ],
      },
      {
        team: "Detroit Lions",
        players: [
          { name: "Jahmyr Gibbs", position: "RB", body: "Detroit's opener ran through him: 156 rushing yards, two touchdowns and another 30 yards receiving. His versatility is the cleanest way to stress Buffalo on every down." },
          { name: "Amon-Ra St. Brown", position: "WR", body: "He caught both of Jared Goff's touchdown passes in Week 1 and remains Detroit's most reliable answer when the offense needs a conversion against tight coverage." },
          { name: "Aidan Hutchinson", position: "EDGE", body: "Detroit's best chance to disrupt Buffalo without sacrificing coverage numbers starts with Hutchinson creating pressure while keeping Allen contained." },
        ],
      },
    ],
    unitEdges: [
      {
        title: "BILLS OFFENSE vs. LIONS DEFENSE",
        edge: "BILLS — SLIGHT",
        body: "Detroit's front can absolutely make this difficult, but Allen's ability to beat pressure with both his arm and legs gives Buffalo an extra answer when the original play breaks down.",
      },
      {
        title: "LIONS OFFENSE vs. BILLS DEFENSE",
        edge: "LIONS — SLIGHT",
        body: "Buffalo has disruptive front-line pieces, but Gibbs plus Detroit's receiving depth can stress the Bills horizontally and vertically. The matchup tilts toward Detroit if Goff consistently gets clean early-down looks.",
      },
    ],
  },
  {
    id: "2026-alabama-mississippi-state",
    title: "Alabama at Mississippi State",
    venue: "Davis Wade Stadium · Starkville",
    kickoffAt: "2026-10-03T16:00:00Z",
    teams: [
      {
        name: "Alabama",
        aliases: ["alabama", "alabama-crimson-tide", "crimson-tide"],
        rank: 7,
        record: "4–0",
        sportsReferenceUrl: "https://www.sports-reference.com/cfb/schools/alabama/2026.html",
      },
      {
        name: "Mississippi State",
        aliases: ["mississippi-state", "mississippi-state-bulldogs", "bulldogs"],
        rank: 16,
        record: "4–0",
        sportsReferenceUrl: "https://www.sports-reference.com/cfb/schools/mississippi-state/2026.html",
      },
    ],
    eventBindings: [[
      { name: "Oregon", aliases: ["oregon", "oregon-ducks", "ducks"] },
      { name: "USC", aliases: ["usc", "usc-trojans", "southern-california", "southern-california-trojans", "trojans"] },
    ]],
    compact: {
      rankingSource: "AP",
      setup: [
        { text: "Mississippi State suddenly has a chance to turn a 4–0 start into something much bigger. The Bulldogs welcome unbeaten Alabama to Starkville one week after their first home win over a ranked opponent since 2014." },
      ],
      things: [
        {
          title: "Alabama can strike fast",
          body: [
            { text: "Keelon Russell", href: "https://www.sports-reference.com/cfb/players/keelon-russell-1.html", emphasis: true },
            { text: " threw for " },
            { text: "365 yards and four touchdowns", emphasis: true },
            { text: " against South Carolina, with Alabama averaging " },
            { text: "8.6 yards per play", emphasis: true },
            { text: ". Mississippi State has to prevent the Tide from creating separation early." },
          ],
        },
        {
          title: "State has more than one answer",
          body: [
            { text: "Kamario Taylor", href: "https://www.sports-reference.com/cfb/players/kamario-taylor-1.html", emphasis: true },
            { text: " threw for " },
            { text: "360 yards", emphasis: true },
            { text: " against Missouri, but " },
            { text: "Fluff Bothwell", href: "https://www.sports-reference.com/cfb/players/fluff-bothwell-1.html", emphasis: true },
            { text: " also ran for " },
            { text: "122", emphasis: true },
            { text: " and " },
            { text: "Anthony Evans III", href: "https://www.sports-reference.com/cfb/players/anthony-evans-iii-1.html", emphasis: true },
            { text: " topped " },
            { text: "100 receiving", emphasis: true },
            { text: ". Alabama can’t make this a one-player offense." },
          ],
        },
        {
          title: "Who controls the pressure?",
          body: [
            { text: "Alabama overwhelmed South Carolina early. Mississippi State trailed Missouri in the second half and answered with " },
            { text: "two fourth-quarter touchdowns", emphasis: true },
            { text: ". If this stays close late, State has already shown it can finish." },
          ],
        },
      ],
      bottomLine: [
        { text: "Alabama wants to make Mississippi State chase the game. State’s best path is to absorb the early punch, keep its entire offense involved and make Alabama win a four-quarter fight in Starkville." },
      ],
    },
  },
  {
    id: "2026-chiefs-raiders",
    title: "Chiefs at Raiders",
    venue: "Allegiant Stadium · Las Vegas",
    kickoffAt: "2026-10-04T20:25:00Z",
    teams: [
      {
        name: "Kansas City Chiefs",
        aliases: ["kansas-city-chiefs", "kansas-city", "chiefs", "kc-chiefs", "kc"],
        record: "3–0",
        sportsReferenceUrl: "https://www.pro-football-reference.com/teams/kan/2026.htm",
        logoUrl: "https://a.espncdn.com/i/teamlogos/nfl/500/kc.png",
        themeColor: "#E31837",
      },
      {
        name: "Las Vegas Raiders",
        aliases: ["las-vegas-raiders", "las-vegas", "raiders", "lv-raiders", "lv"],
        record: "3–0",
        sportsReferenceUrl: "https://www.pro-football-reference.com/teams/rai/2026.htm",
        logoUrl: "https://a.espncdn.com/i/teamlogos/nfl/500/lv.png",
        themeColor: "#000000",
      },
    ],
    eventBindings: [[
      { name: "Las Vegas Raiders", aliases: ["las-vegas-raiders", "las-vegas", "raiders", "lv-raiders", "lv"] },
      { name: "New Orleans Saints", aliases: ["new-orleans-saints", "new-orleans", "saints", "no-saints", "no"] },
    ]],
    compact: {
      leagueLabel: "NFL",
      setup: [
        { text: "Kansas City and Las Vegas are both 3–0, making Sunday’s meeting at Allegiant Stadium an early AFC West showdown. The Chiefs arrive off a 24–10 win in Miami; the Raiders just erased an 11-point deficit in New Orleans to win 35–27." },
      ],
      things: [
        {
          title: "Mahomes is back in rhythm",
          body: [
            { text: "Patrick Mahomes", href: "https://www.pro-football-reference.com/players/M/MahoPa00.htm", emphasis: true },
            { text: " has " },
            { text: "812 passing yards and seven touchdowns", emphasis: true },
            { text: " through three games. Las Vegas has to keep Kansas City from living in the efficient, on-schedule offense that carried the Chiefs to 3–0." },
          ],
        },
        {
          title: "Bowers changes the Raiders’ ceiling",
          body: [
            { text: "Brock Bowers", href: "https://www.pro-football-reference.com/players/B/BoweBr01.htm", emphasis: true },
            { text: " returned in New Orleans with " },
            { text: "10 catches for 116 yards and a touchdown", emphasis: true },
            { text: ", while " },
            { text: "Kirk Cousins", href: "https://www.pro-football-reference.com/players/C/CousKi00.htm", emphasis: true },
            { text: " threw three touchdown passes for the third straight game. Kansas City now has to account for the Raiders’ best mismatch weapon." },
          ],
        },
        {
          title: "Walker can keep Kansas City balanced",
          body: [
            { text: "Kenneth Walker III", href: "https://www.pro-football-reference.com/players/W/WalkKe00.htm", emphasis: true },
            { text: " already has " },
            { text: "360 rushing yards", emphasis: true },
            { text: " at " },
            { text: "5.5 yards per carry", emphasis: true },
            { text: " through three games. If Las Vegas has to honor the run, Mahomes gets a much cleaner menu on early downs." },
          ],
        },
      ],
      bottomLine: [
        { text: "Kansas City wants Mahomes and Walker to keep the game on schedule. Las Vegas needs Cousins and Bowers to keep matching scores, then create the kind of extra possessions that fueled its fourth-quarter comeback in New Orleans." },
      ],
    },
  },
  {
    id: "2026-49ers-seahawks",
    title: "49ers at Seahawks",
    venue: "Lumen Field · Seattle",
    kickoffAt: "2026-10-11T20:25:00Z",
    teams: [
      {
        name: "San Francisco 49ers",
        aliases: ["san-francisco-49ers", "san-francisco", "49ers", "sf-49ers", "sf", "sfo"],
        record: "4–0",
        sportsReferenceUrl: "https://www.pro-football-reference.com/teams/sfo/2026.htm",
        logoUrl: "https://a.espncdn.com/i/teamlogos/nfl/500/sf.png",
        themeColor: "#AA0000",
      },
      {
        name: "Seattle Seahawks",
        aliases: ["seattle-seahawks", "seattle", "seahawks", "sea"],
        record: "3–1",
        sportsReferenceUrl: "https://www.pro-football-reference.com/teams/sea/2026.htm",
        logoUrl: "https://a.espncdn.com/i/teamlogos/nfl/500/sea.png",
        themeColor: "#002244",
      },
    ],
    compact: {
      leagueLabel: "NFL",
      setup: [
        { text: "San Francisco brings a 4–0 start into Seattle for the first meeting since the Seahawks ended the 49ers’ 2025 season with a 41–6 divisional-round win at Lumen Field. Seattle is 3–1, but San Francisco has won four straight regular-season games in this building — the playoff memory and the recent road history point in opposite directions." },
      ],
      things: [
        {
          title: "Seattle’s pressure vs. Purdy’s timing",
          body: [
            { text: "Seattle pressured Justin Herbert on 55% of his dropbacks", emphasis: true },
            { text: " in Week 4 and finished with four sacks. " },
            { text: "Brock Purdy", href: "https://www.pro-football-reference.com/players/P/PurdBr00.htm", emphasis: true },
            { text: " just answered a slow first half against Denver with two touchdown passes after the break. If Seattle can speed up his clock without selling out, it can take San Francisco out of the rhythm that has carried the 49ers to 4–0." },
          ],
        },
        {
          title: "JSN is Seattle’s matchup problem",
          body: [
            { text: "Jaxon Smith-Njigba", href: "https://www.pro-football-reference.com/players/S/SmitJa06.htm", emphasis: true },
            { text: " has " },
            { text: "32 catches, 481 yards and six touchdowns", emphasis: true },
            { text: " through four games. Even on a quieter afternoon against the Chargers he still produced 76 yards. San Francisco has to keep him from turning routine completions into the explosives that can tilt the game at Lumen." },
          ],
        },
        {
          title: "McCaffrey keeps the whole menu open",
          body: [
            { text: "Christian McCaffrey", href: "https://www.pro-football-reference.com/players/M/McCaCh01.htm", emphasis: true },
            { text: " has " },
            { text: "218 rushing yards and four rushing touchdowns", emphasis: true },
            { text: " through four games, plus another 122 yards as a receiver. Seattle cannot treat him as only a run-game problem; his ability to move the chains underneath is what lets Kyle Shanahan keep Purdy out of obvious passing downs." },
          ],
        },
      ],
      bottomLine: [
        { text: "San Francisco wants Purdy playing on schedule with McCaffrey forcing Seattle to defend every part of the formation. Seattle wants its pressure package to create long-yardage situations, then let Smith-Njigba become the game’s biggest coverage problem. The team that controls early downs should control the shape of the rematch." },
      ],
    },
  },
  {
    id: "2026-patriots-bears-week7",
    title: "Patriots at Bears",
    venue: "Soldier Field · Chicago",
    kickoffAt: "2026-10-23T00:15:00Z",
    teams: [
      {
        name: "New England Patriots",
        aliases: ["new-england-patriots", "new-england", "patriots", "ne-patriots", "ne"],
        record: "4–2",
        sportsReferenceUrl: "https://www.pro-football-reference.com/teams/nwe/2026.htm",
        logoUrl: "https://a.espncdn.com/i/teamlogos/nfl/500/ne.png",
        themeColor: "#002244",
      },
      {
        name: "Chicago Bears",
        aliases: ["chicago-bears", "chicago", "bears", "chi"],
        record: "4–2",
        sportsReferenceUrl: "https://www.pro-football-reference.com/teams/chi/2026.htm",
        logoUrl: "https://a.espncdn.com/i/teamlogos/nfl/500/chi.png",
        themeColor: "#0B162A",
      },
    ],
    compact: {
      leagueLabel: "NFL",
      setup: [
        { text: "Both teams enter Thursday night at 4–2, but their paths here look different: New England brings a three-game winning streak under Drake Maye, while Caleb Williams just returned from a three-game injury absence to lead Chicago past Atlanta 31–23. Chicago leads the league at 160.7 rushing yards per game; the Patriots bring a top-ten total defense and a serious challenge to that rhythm." },
      ],
      things: [
        {
          title: "Chicago's rushing attack vs. New England's front",
          body: [
            { text: "The Bears average 160.7 rushing yards per game", emphasis: true },
            { text: ", best in the NFL entering Week 7, while the Patriots allow 91.8. D'Andre Swift and the offensive line need to create manageable second downs; if New England forces longer passing situations, its coverage can challenge Williams without constantly loading the box." },
          ],
        },
        {
          title: "Maye vs. the Bears' coverage structure",
          body: [
            { text: "Drake Maye", href: "https://www.patriots.com/team/players-roster/drake-maye/", emphasis: true },
            { text: " has helped steady a Patriots offense averaging 243.5 passing yards per game. Chicago allows 211.8 through the air and just 90.5 on the ground. The key is whether Maye can win from the pocket when Chicago limits easy run looks and keeps him from extending plays." },
          ],
        },
        {
          title: "Williams after the comeback",
          body: [
            { text: "Caleb Williams", href: "https://www.espn.com/nfl/player/_/id/4431611/caleb-williams", emphasis: true },
            { text: " completed 30 of 36 passes for 305 yards and a touchdown in his return against Atlanta. New England will offer more resistance than the Falcons did: Chicago must protect his rhythm, use motion and quick outlets, and resist turning a short-week matchup into a succession of difficult third downs." },
          ],
        },
      ],
      bottomLine: [
        { text: "Chicago's best route is to own early downs with Swift and let Williams operate on schedule. New England's is to contain that ground game, force passing situations and trust Maye to finish drives against a Bears defense that has been difficult to run on. Both teams have legitimate paths, but controlling the line of scrimmage should dictate which quarterback gets the easier night." },
      ],
    },
    setup: [
      "Two 4–2 teams meet under the Thursday-night lights at Soldier Field. Chicago comes off Caleb Williams' return against Atlanta, a 31–23 win in which he completed 30 of 36 passes for 305 yards and a touchdown. New England has won three straight with Drake Maye leading a balanced offense.",
      "This is a physical clash of strengths rather than a pure quarterback shootout. Chicago's 160.7 rushing yards per game lead the league, but New England gives up only 91.8 on the ground; the Bears defense allows just 90.5 rushing yards itself. Whichever offense keeps second down manageable should have the clearer route to sustained drives.",
    ],
    keyMatchups: [
      {
        title: "Chicago's backs and offensive line vs. New England's run defense",
        body: "Chicago has made the ground game an organizing principle of its offense. Swift's ability to create positive first downs matters against a New England unit allowing just 91.8 rushing yards per game. If the Patriots win early downs without heavy safety help, they can dedicate more coverage resources to Williams.",
        edge: "Even",
      },
      {
        title: "Caleb Williams vs. the Patriots' coverage and pressure",
        body: "Williams was decisive in his return, completing 83.3 percent of his attempts at Atlanta with a 111.2 passer rating. The short turnaround tests his ability to stay in structure against a top-ten total defense rather than relying on extended plays. Chicago needs clean protection calls and quick answers to pressure.",
        edge: "Even",
      },
      {
        title: "Drake Maye vs. Chicago's disciplined front",
        body: "New England averages 243.5 passing yards per game, but Chicago pairs strong coverage production with a run defense yielding just 90.5 yards per game. Maye's movement can create openings; the Bears' challenge is to pressure without opening escape routes or leaving receivers uncovered on second-reaction plays.",
        edge: "Even",
      },
    ],
    pathsToWin: [
      {
        team: "New England Patriots",
        body: "Hold Swift and the Bears' ground game below its usual production, use four-man pressure to keep Williams behind the chains, and make Maye comfortable in the quick game. New England does not need a barrage of big plays if it wins possession quality and red-zone execution.",
      },
      {
        team: "Chicago Bears",
        body: "Keep the rushing attack credible, let Williams distribute on schedule, and finish drives instead of settling for field goals. Defensively, Chicago must contain Maye's movement and force New England to sustain long drives against a unit that has been hard to run on.",
      },
    ],
    playersToWatch: [
      {
        team: "New England Patriots",
        players: [
          { name: "Drake Maye", position: "QB", body: "His decision-making and ability to extend plays drive the Patriots' offense. Chicago will try to keep him in the pocket and force patient progressions." },
          { name: "Rhamondre Stevenson", position: "RB", body: "New England needs efficient early-down carries to avoid asking Maye to throw into predictable passing looks all night." },
          { name: "Hunter Henry", position: "TE", body: "A valuable underneath and middle-of-field target when Chicago's coverage takes away longer-developing routes." },
        ],
      },
      {
        team: "Chicago Bears",
        players: [
          { name: "Caleb Williams", position: "QB", body: "Fresh off an 83.3-percent completion game at Atlanta, he now faces a tougher defense on a short week." },
          { name: "D'Andre Swift", position: "RB", body: "Chicago's rushing identity runs through him. Strong early-down gains can open the full passing menu." },
          { name: "Colston Loveland", position: "TE", body: "His ability to settle into intermediate windows gives Williams an option when New England crowds the line or takes away quick throws outside." },
        ],
      },
    ],
    unitEdges: [
      {
        title: "PATRIOTS OFFENSE vs. BEARS DEFENSE",
        edge: "EVEN",
        body: "Maye's passing efficiency and movement give New England solutions, but Chicago has the defensive balance to make the Patriots earn yards on the ground and through the air.",
      },
      {
        title: "BEARS OFFENSE vs. PATRIOTS DEFENSE",
        edge: "EVEN",
        body: "Chicago's top-ranked rushing attack is a real advantage in many matchups. New England's strong run defense reduces it, leaving Williams' protection and short-week decision-making as the swing factors.",
      },
    ],
  },
  {
    id: "2026-georgia-alabama",
    title: "Georgia at Alabama",
    venue: "Bryant-Denny Stadium · Tuscaloosa",
    kickoffAt: "2026-10-10T23:30:00Z",
    teams: [
      {
        name: "Georgia",
        aliases: ["georgia", "georgia-bulldogs", "bulldogs", "uga"],
        rank: 2,
        record: "5–0",
        sportsReferenceUrl: "https://www.sports-reference.com/cfb/schools/georgia/2026.html",
        logoUrl: "https://a.espncdn.com/i/teamlogos/ncaa/500/61.png",
        themeColor: "#BA0C2F",
      },
      {
        name: "Alabama",
        aliases: ["alabama", "alabama-crimson-tide", "crimson-tide", "bama"],
        rank: 6,
        record: "5–0",
        sportsReferenceUrl: "https://www.sports-reference.com/cfb/schools/alabama/2026.html",
        logoUrl: "https://a.espncdn.com/i/teamlogos/ncaa/500/333.png",
        themeColor: "#9E1B32",
      },
    ],
    compact: {
      rankingSource: "AP",
      setup: [
        { text: "No. 2 Georgia and No. 6 Alabama arrive in Tuscaloosa at 5–0 after splitting two meetings last season: Alabama won the regular-season game 24–21, then Georgia answered 28–7 in the SEC Championship Game. Both teams have been efficient enough to avoid much late-game stress so far, so the first real heavyweight test for each is about which quarterback stays comfortable when the easy answers disappear." },
      ],
      things: [
        {
          title: "Stockton vs. Alabama’s pressure",
          body: [
            { text: "Gunner Stockton", href: "https://www.sports-reference.com/cfb/players/gunner-stockton-1.html", emphasis: true },
            { text: " is completing " },
            { text: "75.5% of his passes with 13 touchdowns and one interception", emphasis: true },
            { text: " through five games. Alabama just posted a season-high five sacks at Mississippi State. If the Tide can force Stockton off his first read without giving up scramble lanes, Georgia loses the clean rhythm that has made the offense so efficient." },
          ],
        },
        {
          title: "Russell’s explosives vs. Georgia’s structure",
          body: [
            { text: "Keelon Russell", href: "https://www.sports-reference.com/cfb/players/keelon-russell-1.html", emphasis: true },
            { text: " has thrown for " },
            { text: "1,414 yards and 11 touchdowns", emphasis: true },
            { text: " while Alabama has scored at least 45 points in every game. Georgia has not allowed more than 20. The Bulldogs’ secondary has to make Alabama drive the field instead of letting Russell turn one clean pocket into six points." },
          ],
        },
        {
          title: "Turnovers can change the entire game",
          body: [
            { text: "Georgia forced four turnovers", emphasis: true },
            { text: " in its win over Oklahoma. Alabama turned Mississippi State’s first possession into a fumble recovery and later added a pick-six, but the Tide offense also put the ball on the ground multiple times. In a matchup this evenly talented, one short field may matter more than another 50 yards of offense." },
          ],
        },
      ],
      bottomLine: [
        { text: "Georgia wants Stockton protected well enough to make Alabama defend the full field and keep the game out of obvious passing downs. Alabama wants Russell’s explosiveness plus its pressure package to create separation before Georgia can settle in. With both teams 5–0, possession quality — pressure, turnovers and field position — is the cleanest path to deciding which offense actually gets to play its preferred game." },
      ],
    },
  },
];

function normalizeTeamToken(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function boutIncludesTeam(bout: PickBout, team: FootballMatchupTeam) {
  const boutTokens = [
    bout.redFighterSlug,
    bout.redFighterName,
    bout.blueFighterSlug,
    bout.blueFighterName,
    bout.homeTeamSlug ?? "",
    bout.awayTeamSlug ?? "",
  ].map(normalizeTeamToken);

  return team.aliases.some((alias) => boutTokens.includes(normalizeTeamToken(alias)));
}

export function footballMatchupBreakdownsForEvent(event: PickEvent | null) {
  if (event?.sport !== "football") return [];

  // The archive is not a schedule: a divisional rematch can have the same
  // two teams in a later week. Undated or placeholder-bound editorials are
  // not eligible for automatic display; preserve their original archive data.
  return [...FOOTBALL_MATCHUP_BREAKDOWNS, ...FOOTBALL_OCTOBER_13_FEATURED].filter((breakdown) => {
    const kickoff = Date.parse(breakdown.kickoffAt ?? "");
    if (!Number.isFinite(kickoff)) return false;
    return event.bouts.some((bout) => {
      const boutKickoff = Date.parse(bout.locksAt ?? "");
      return Number.isFinite(boutKickoff)
        && Math.abs(kickoff - boutKickoff) < 24 * 60 * 60 * 1000
        && breakdown.teams.every((team) => boutIncludesTeam(bout, team));
    });
  });
}
