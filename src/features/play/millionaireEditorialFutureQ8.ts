import type { MillionaireFutureRewriteSeed } from "./millionaireEditorialFutureErrata";

/**
 * Future-only replacement Q8 candidates. All are editorial HOLD, despite
 * the included independently retrieved primary-source event summaries.
 * The published legacy Q8s are immutable. Q8 has zero lifelines / Stat Sheet.
 */
type Evidence = MillionaireFutureRewriteSeed["evidence"][number];
function q8(
  id: string,
  type: string,
  prompt: string,
  choices: readonly [string, string, string, string],
  answer: string,
  explanation: string,
  evidence?: Evidence,
): MillionaireFutureRewriteSeed {
  return { id, type, prompt, choices, answer, explanation, statSheet: null, evidence: evidence ? [evidence] : [] };
}
export const MILLIONAIRE_FUTURE_Q8_REWRITES: Record<string, MillionaireFutureRewriteSeed> = {
  // Replace Craig Morton trivia with the 2021-season AFC title overtime turnover.
  "nfl:3:7": q8(
    "millionaire-nfl-future-vonn-bell-bengals-afc-title-2022-q8", "afc-championship-turnovers",
    "Which Bengals safety intercepted Patrick Mahomes in overtime to set up Cincinnati's January 2022 AFC title victory?",
    ["Vonn Bell", "Jessie Bates III", "Mike Hilton", "Chidobe Awuzie"], "Vonn Bell",
    "Jessie Bates III tipped Mahomes' overtime pass, and Vonn Bell secured the interception. The turnover led to Evan McPherson's game-winning field goal as Cincinnati beat Kansas City 27–24.",
    { authority: "NFL", url: "https://amp.nfl.com/news/bengals-defense-never-batted-an-eye-chiefs-bell-mahomes-hubbard-bates", supportingDetail: "NFL confirms Bates deflected Mahomes' deep ball, Bell intercepted it in overtime, and Cincinnati won the AFC Championship 27–24." },
  ),
  // Replace 1983 draft trivia with a memorable Super Bowl LIV comeback.
  "nfl:4:7": q8(
    "millionaire-nfl-future-damien-williams-sb-liv-double-td-q8", "super-bowl-comebacks",
    "Which Chiefs running back scored BOTH a receiving touchdown and a rushing touchdown in the fourth quarter of Super Bowl LIV?",
    ["Damien Williams", "LeSean McCoy", "Darwin Thompson", "Anthony Sherman"], "Damien Williams",
    "Damien Williams caught Patrick Mahomes' go-ahead five-yard touchdown pass, then sealed Kansas City's 31–20 Super Bowl LIV win over San Francisco with a 38-yard rushing touchdown.",
    { authority: "Kansas City Chiefs", url: "https://www.chiefs.com/news/upon-further-review-10-quick-facts-following-the-chiefs-victory-in-super-bowl-li", supportingDetail: "Official Chiefs account confirms Williams caught a fourth-quarter TD pass and scored the late rushing TD in Super Bowl LIV." },
  ),
  "nfl:0:7": q8(
    "millionaire-nfl-future-dejean-super-bowl-lix-q8", "super-bowl-pick-six",
    "Which Eagles rookie cornerback intercepted Patrick Mahomes for a touchdown in Super Bowl LIX?",
    ["Cooper DeJean", "Quinyon Mitchell", "Darius Slay", "C.J. Gardner-Johnson"], "Cooper DeJean",
    "Cooper DeJean intercepted Patrick Mahomes and returned it 38 yards for a touchdown in the second quarter of Super Bowl LIX on February 9, 2025—his 22nd birthday. Philadelphia's defense helped the Eagles defeat Kansas City 40–22.",
    { authority: "NFL", url: "https://www.nfl.com/_amp/eagles-birthday-boy-cooper-dejean-super-bowl-pick-six-still-doesnt-feel-real", supportingDetail: "NFL confirms the rookie cornerback's 38-yard pick-six against Mahomes in Super Bowl LIX." },
  ),
  "nfl:1:7": q8(
    "millionaire-nfl-future-willie-brown-super-bowl-xi-q8", "super-bowl-interception-history",
    "Which Raiders defender returned an interception 75 yards for a touchdown in Super Bowl XI against Minnesota?",
    ["Willie Brown", "Jack Tatum", "Skip Thomas", "George Atkinson"], "Willie Brown",
    "Willie Brown intercepted Minnesota quarterback Fran Tarkenton in the fourth quarter of Super Bowl XI and ran 75 yards along the sideline for a touchdown. The 36-year-old Raiders cornerback helped Oakland secure a 32–14 championship victory in January 1977.",
    { authority: "Raiders official Super Bowl XI history", url: "https://www.raiders.com/history/super-bowl-xi", supportingDetail: "The Raiders' own championship account confirms Willie Brown's 75-yard interception-return touchdown against Minnesota in Super Bowl XI." },
  ),
  "nfl:2:7": q8(
    "millionaire-nfl-future-hubbard-ravens-fumble-q8", "playoff-turning-points",
    "Which Bengals defender returned a Ravens goal-line fumble 98 yards for a touchdown in the January 2023 playoffs?",
    ["Sam Hubbard", "Logan Wilson", "Trey Hendrickson", "Joseph Ossai"], "Sam Hubbard",
    "With Baltimore threatening from Cincinnati's one-yard line in the fourth quarter of the January 2023 AFC wild-card game, Logan Wilson dislodged Tyler Huntley's goal-line fumble. Bengals defender Sam Hubbard recovered it and raced 98 yards for a touchdown in the 24–17 win.",
    { authority: "NFL", url: "https://www.nfl.com/news/bengals-sam-hubbard-on-game-winning-fumble-return-you-can-t-replicate-a-feeling-", supportingDetail: "NFL recaps Wilson's forced fumble and Hubbard's 98-yard touchdown against Baltimore." },
  ),
  "nfl:5:7": q8(
    "millionaire-nfl-future-larry-fitzgerald-ot-2015-q8", "playoff-finish",
    "Who scored Arizona's walk-off overtime touchdown against Green Bay in the 2015 season's NFC divisional playoffs?",
    ["Larry Fitzgerald", "John Brown", "Michael Floyd", "David Johnson"], "Larry Fitzgerald",
    "Larry Fitzgerald first took a Carson Palmer pass 75 yards to the Packers' five-yard line in overtime, then caught Palmer's five-yard shovel pass for the winner. Arizona defeated Green Bay 26–20 in the January 2016 divisional round.",
    { authority: "NFL / Packers", url: "https://www.packers.com/news/packers-defense-had-its-chances-16708510", supportingDetail: "Packers' divisional-round recap describes Fitzgerald's overtime touchdown following his long catch-and-run." },
  ),
  "nfl:6:7": q8(
    "millionaire-nfl-future-2001-tuck-rule-woodson-q8", "playoff-controversy",
    "Which Raiders defender knocked the ball from Tom Brady on the controversial Tuck Rule play in the 2001 season's AFC divisional playoff?",
    ["Charles Woodson", "Greg Biekert", "Eric Allen", "Tory James"], "Charles Woodson",
    "Charles Woodson struck Tom Brady's throwing arm and dislodged the football late in New England's January 19, 2002 divisional playoff game against Oakland. Raiders linebacker Greg Biekert recovered, but replay applied the then-current Tuck Rule to overturn the fumble. New England tied the snowy game and won 16–13 in overtime.",
    { authority: "New England Patriots", url: "https://www.patriots.com/news/patriots-earn-spot-in-afc-championship-game-120896", supportingDetail: "Patriots' Jan. 2002 game report identifies Woodson forcing the would-be fumble, reversal under the Tuck Rule, and overtime win." },
  ),
  "nfl:7:7": q8(
    "millionaire-nfl-future-vernon-davis-saints-2011-q8", "playoff-finish",
    "Who caught Alex Smith's winning touchdown with nine seconds left against New Orleans in the 2011 season's NFC playoffs?",
    ["Vernon Davis", "Michael Crabtree", "Delanie Walker", "Ted Ginn Jr."], "Vernon Davis",
    "Vernon Davis caught Alex Smith's 14-yard touchdown pass with nine seconds remaining on January 14, 2012, giving San Francisco a 36–32 divisional playoff victory over New Orleans. The play became known as 'The Catch III' in 49ers postseason lore.",
    { authority: "San Francisco 49ers", url: "https://www.49ers.com/news/49ers-top-100-games-history", supportingDetail: "Team history identifies Davis as the nine-seconds-remaining winning receiver." },
  ),
  "nfl:9:7": q8(
    "millionaire-nfl-future-noah-brown-hail-mary-q8", "late-game-heaves",
    "Which Washington receiver caught Jayden Daniels' tipped, game-winning Hail Mary against Chicago in October 2024?",
    ["Noah Brown", "Terry McLaurin", "Zach Ertz", "Luke McCaffrey"], "Noah Brown",
    "Washington receiver Noah Brown came down with Jayden Daniels' deflected 52-yard Hail Mary as time expired against Chicago on October 27, 2024. The walk-off touchdown turned a late deficit into the Commanders' 18–15 win over the Bears.",
    { authority: "NFL", url: "https://www.nfl.com/news/bears-cb-tyrique-stevenson-taunts-commanders-fans-during-final-play-hail-mary", supportingDetail: "NFL describes the tipped Daniels pass that Brown caught to defeat Chicago." },
  ),
  "cfb:0:7": q8(
    "millionaire-cfb-future-2007-fiesta-rabb-q8", "bowl-iconic-play",
    "Who scored Boise State's touchdown on the hook-and-lateral in the final seconds of the 2007 Fiesta Bowl?",
    ["Jerard Rabb", "Drisan James", "Ian Johnson", "Jared Zabransky"], "Jerard Rabb",
    "On fourth-and-18 while Boise State trailed Oklahoma 35–28 in the January 2007 Fiesta Bowl, Jared Zabransky threw to Drisan James, who lateraled to Jerard Rabb. Rabb finished the 50-yard play with seven seconds left. The extra point tied the game at 35, and Boise State won 43–42 in overtime.",
    { authority: "College Football Hall of Fame", url: "https://www.cfbhall.com/news-and-happenings/blog/greatest-moments-in-college-football-boise-state-vs-oklahoma-2007-fiesta-bowl-game/", supportingDetail: "Hall history traces the 4th-and-18 hook-and-lateral from James to Rabb and his touchdown." },
  ),
  "cfb:1:7": q8(
    "millionaire-cfb-future-barry-sanders-2628-q8", "heisman-milestone",
    "Which Oklahoma State star rushed for 2,628 yards in the 1988 regular season on his way to the Heisman Trophy?",
    ["Barry Sanders", "Marcus Allen", "Mike Rozier", "Ricky Williams"], "Barry Sanders",
    "Barry Sanders rushed for 2,628 yards and 37 touchdowns across 11 regular-season games for Oklahoma State in 1988, averaging 238.9 rushing yards per game. He earned the Heisman Trophy for his historic season.",
    { authority: "Heisman Trust", url: "https://www.heisman.com/records-statistics/", supportingDetail: "Trust's season rushing leaders list Sanders with 2,628 rushing yards in 1988." },
  ),
  "cfb:2:7": q8(
    "millionaire-cfb-future-tcu-2010-patterson-q8", "bowl-coaching",
    "Who coached TCU to a 13-0 season capped by a Rose Bowl victory over Wisconsin after the 2010 season?",
    ["Gary Patterson", "Sonny Dykes", "Dennis Franchione", "Pat Fitzgerald"], "Gary Patterson",
    "Gary Patterson coached TCU to a perfect 13–0 season in 2010, capped by its 21–19 Rose Bowl victory over Wisconsin on January 1, 2011. The Horned Frogs finished ranked No. 2 nationally and Patterson earned a national coaching award.",
    { authority: "TCU Athletics", url: "https://gofrogs.com/news/2011/1/20/Patterson_Receives_National_Coaching_Honor", supportingDetail: "TCU's 2011 coaches award report names Patterson and the 13-0 Rose Bowl campaign." },
  ),
  "cfb:3:7": q8(
    "millionaire-cfb-future-blackmon-biletnikoff-q8", "college-receivers",
    "Which Oklahoma State receiver won the Biletnikoff Award in BOTH 2010 and 2011?",
    ["Justin Blackmon", "Dez Bryant", "James Washington", "Michael Crabtree"], "Justin Blackmon",
    "Justin Blackmon won the Fred Biletnikoff Award at Oklahoma State in both 2010 and 2011, one of only two receivers to win the award twice. He gained 1,782 receiving yards and scored 20 receiving touchdowns as a sophomore in 2010.",
    { authority: "Oklahoma State Athletics", url: "https://okstate.com/sports/2015/3/17/GEN_2014010114", supportingDetail: "School Hall of Honor biography lists Blackmon's 2010 and 2011 Biletnikoff awards." },
  ),
  "cfb:4:7": q8(
    "millionaire-cfb-future-matthew-golden-peach-2025-q8", "playoff-overtime",
    "Which Texas receiver caught Quinn Ewers' fourth-and-13 touchdown pass in overtime against Arizona State in January 2025?",
    ["Matthew Golden", "Gunnar Helm", "Isaiah Bond", "DeAndre Moore Jr."], "Matthew Golden",
    "Matthew Golden caught Quinn Ewers' 28-yard touchdown pass on fourth-and-13 in the first overtime of the January 1, 2025 Peach Bowl quarterfinal against Arizona State. Golden's touchdown forced another overtime; Texas won 39–31 after Andrew Mukuba intercepted a pass to end the game.",
    { authority: "Texas Athletics", url: "https://texaslonghorns.com/news/2025/1/22/no-4-3-3-footballs-ewers-named-to-davey-o-brien-postseason-great-8", supportingDetail: "Texas confirms Golden's 28-yard first-OT conversion and double-overtime win." },
  ),
  "cfb:5:7": q8(
    "millionaire-cfb-future-rod-moore-2023-game-q8", "rivalry-clinchers",
    "Which Michigan defender intercepted Kyle McCord with 25 seconds left to seal the 2023 win over Ohio State?",
    ["Rod Moore", "Will Johnson", "Mike Sainristil", "Junior Colson"], "Rod Moore",
    "Michigan safety Rod Moore intercepted Ohio State quarterback Kyle McCord with 25 seconds left on November 25, 2023, making a diving pick at Michigan's 21-yard line. The turnover clinched a 30–24 Wolverines win and the Big Ten East title. Teammate Will Johnson made an earlier interception but not this decisive one.",
    { authority: "Michigan Athletics", url: "https://mgoblue.com/news/2023/11/25/football-corum-late-game-heroics-lift-michigan-to-another-victory-over-no-2-ohio-state", supportingDetail: "Michigan's official recap names Rod Moore's interception at 25 seconds remaining; the 30–24 win secured Big Ten East title." },
  ),
  "cfb:8:7": q8(
    "millionaire-cfb-future-1993-ward-heisman-nba-q8", "two-sport-careers",
    "Which 1993 Heisman winner later played professional basketball in the NBA instead of pursuing an NFL career?",
    ["Charlie Ward", "Chris Weinke", "Jameis Winston", "Danny Kanell"], "Charlie Ward",
    "Florida State quarterback Charlie Ward won the 1993 Heisman Trophy during the Seminoles' national championship season, but chose basketball rather than the NFL. The New York Knicks drafted him 26th overall in 1994, beginning a 12-season NBA career.",
    { authority: "Heisman Trust", url: "https://www.heisman.com/heisman-winners/charlie-ward/", supportingDetail: "Trust's player profile confirms both the 1993 Heisman and his NBA career." },
  ),
  "cfb:9:7": q8(
    "millionaire-cfb-future-bullard-2023-tcu-q8", "championship-defense",
    "Which Georgia defender intercepted two passes AND recovered a fumble against TCU in the January 2023 national championship?",
    ["Javon Bullard", "Kelee Ringo", "Malaki Starks", "Christopher Smith"], "Javon Bullard",
    "Georgia defensive back Javon Bullard intercepted two TCU passes and recovered a Horned Frogs fumble, all during the first half of the January 2023 national championship. Bullard was named Defensive Player of the Game in Georgia's 65–7 win. He is credited with recovering, not necessarily forcing, the fumble.",
    { authority: "College Football Playoff", url: "https://collegefootballplayoff.com/sports/2023/1/26/ncg-recap-2023", supportingDetail: "CFP identifies Bullard as Defensive Player of the Game with two interceptions and a fumble recovery against TCU." },
  ),
  "ufc:0:7": q8(
    "millionaire-ufc-future-ngannou-rozenstruik-249-q8", "heavyweight-finishes",
    "Who knocked out Jairzinho Rozenstruik in only 20 seconds at UFC 249?",
    ["Francis Ngannou", "Derrick Lewis", "Curtis Blaydes", "Alexander Volkov"], "Francis Ngannou",
    "Francis Ngannou floored previously unbeaten Jairzinho Rozenstruik with a left hand and finished him just 20 seconds into Round 1 at UFC 249 on May 9, 2020, stopping the contender's undefeated rise.",
    { authority: "UFC official UFC 249 results", url: "https://www.ufc.com/news/ufc-249-results-ferguson-gaethje-cruz-cejudo", supportingDetail: "UFC records Ngannou's first-round knockout of Rozenstruik at 0:20." },
  ),
  "ufc:2:7": q8(
    "millionaire-ufc-future-poirier-saint-denis-299-q8", "lightweight-comebacks",
    "Who knocked out Benoit Saint Denis in Round 2 of their UFC 299 lightweight showdown?",
    ["Dustin Poirier", "Justin Gaethje", "Arman Tsarukyan", "Charles Oliveira"], "Dustin Poirier",
    "Dustin Poirier survived Benoît Saint Denis' early pressure before scoring a knockout at 2:32 of Round 2 in their UFC 299 lightweight fight on March 9, 2024 in Miami.",
    { authority: "UFC official UFC 299 results", url: "https://www.ufc.com/news/main-card-results-highlights-winner-interviews-ufc-299-omalley-vs-vera-2", supportingDetail: "UFC records Poirier defeating Benoit Saint Denis by second-round KO at 2:32." },
  ),
  "ufc:3:7": q8(
    "millionaire-ufc-future-253-blachowicz-q8", "vacant-title-fight",
    "Who defeated Dominick Reyes at UFC 253 to win the vacant light heavyweight championship?",
    ["Jan Błachowicz", "Glover Teixeira", "Jiri Prochazka", "Alex Pereira"], "Jan Błachowicz",
    "Jan Błachowicz defeated Dominick Reyes by TKO at 4:36 of Round 2 at UFC 253 in September 2020, capturing the vacant light heavyweight championship after Jon Jones relinquished the belt.",
    { authority: "UFC title lineage", url: "https://www.ufc.com/news/ufc-253-adesanya-vs-costa-live-fight-island-results", supportingDetail: "Official lineage records Blachowicz taking the vacant belt from Reyes at UFC 253." },
  ),
  "ufc:4:7": q8(
    "millionaire-ufc-future-machida-evans-98-q8", "light-heavyweight-history",
    "Who knocked out Rashad Evans in Round 2 at UFC 98 to win the light heavyweight championship?",
    ["Lyoto Machida", "Quinton Jackson", "Jon Jones", "Forrest Griffin"], "Lyoto Machida",
    "Lyoto Machida handed unbeaten Rashad Evans his first professional loss with a knockout at 3:57 of Round 2 at UFC 98 in May 2009, taking the light heavyweight championship from Evans.",
    { authority: "UFC light heavyweight title history", url: "https://www.ufc.com/news/10-best-light-heavyweight-title-fights", supportingDetail: "UFC confirms Machida's knockout of Evans at 3:57 of Round 2 to capture the title." },
  ),
  "ufc:5:7": q8(
    "millionaire-ufc-future-aspinall-volkov-london-q8", "heavyweight-submissions",
    "Who submitted Alexander Volkov with a straight armlock in the first round of the March 2022 UFC London main event?",
    ["Tom Aspinall","Curtis Blaydes","Ciryl Gane","Sergei Pavlovich"], "Tom Aspinall",
    "Tom Aspinall took Alexander Volkov down twice during Round 1, then secured a straight armlock submission at 3:45 of that round in the March 19, 2022 UFC London main event. The victory marked a major heavyweight breakthrough before his home crowd.",
    {"authority":"UFC London official results","url":"https://www.ufc.com/news/ufc-fight-night-volkov-vs-aspinall-results-highlights-winners-interviews-ufc-london","supportingDetail":"UFC confirms Aspinall submitted Volkov with a straight armlock in Round 1 at 3:45 on March 19, 2022."},
  ),

};
