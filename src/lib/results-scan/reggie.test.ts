import { describe, it, expect } from 'vitest'
import { reggieResultsUrl, findReggieLink, parseReggieMedals } from './reggie'
import { clubFindings } from './parse'

// Synthetic page shaped like reggiebeer.com/ReggieWeb.php (all names fake).
const PAGE = `<html><head><title>Results for Fake Cup 2026</title>
<script>
// aaReggieMedals is an array of arrays of medal data, self documented
var cRegPlace=0,cRegType=1,cRegShow=2,cRegName=3,cRegGroup=4,cRegStyle=5,cRegBeer=6,cRegClub=7,cCoBrewer=8,cEntrantID=9,cCertificationRank=10,cEntryID=11,cScore=12;
var aaReggieMedals=[ // Regular Medals: MedalPlace,MedalType=0,ShowLabel,BrewerName,Group,Style,BeerName,Club,CoBrewer,...
 ["1","0","1","Alex Fakename","Wheat / Witbier","10A: Weissbier","Fluffy Cloud","Wake County Brusaders (Raleigh, NC)","","111","","9001","41"]
,["3","0","1","Casey Example","Belgian / Farmhouse","25B: Saison","Don't \\"Hate\\" Me","Wake County Brusader (Cary, NC)","","112","<span style='float:right' title='BJCP // Program'>R</span>","9002","36"]
,["2","0","1","Drew Fixture","IPA","21A: American IPA","Hop Bomb","Other Club Brewers (Durham, NC)","","113","","9003","38"]
,["1","1","1","Alex Fakename","Best of Show","10A: Weissbier","Fluffy Cloud","Wake County Brusaders (Raleigh, NC)","","111","","9001","41"]
,["2","1","1","Casey Example","Best of Show","25B: Saison","Don't \\"Hate\\" Me","Wake County Brusader (Cary, NC)","","112","","9002","36"]
,["1","2","0","Alex Fakename","Heavy Medal - Brewer","details","22"]
,["1","3","0","Wake County Brusaders","Heavy Medal - Club","details","40"]
];
var xaParticipantDetail=[];
</script></head><body><table><tr><th>Medal</th></tr></table></body></html>`

describe('reggieResultsUrl', () => {
  it('maps an entry link (CompetitionID=LETTERS+number) to the public results page', () => {
    expect(reggieResultsUrl('https://reggiebeer.com/ReggieEntry.php?CompetitionID=BVBWFN1000989'))
      .toBe('https://reggiebeer.com/ReggieWeb.php?Web=1000989')
  })
  it('keeps a results link as-is (canonicalised)', () => {
    expect(reggieResultsUrl('https://www.reggiebeer.com/ReggieWeb.php?Web=1000998&x=1'))
      .toBe('https://reggiebeer.com/ReggieWeb.php?Web=1000998')
  })
  it('returns null for non-Reggie or id-less links', () => {
    expect(reggieResultsUrl('https://brewingcompetitions.com/usopen/')).toBeNull()
    expect(reggieResultsUrl('https://reggiebeer.com/ReggieLogin.php')).toBeNull()
    expect(reggieResultsUrl('not a url')).toBeNull()
  })
})

describe('findReggieLink', () => {
  it('finds a Reggie competition link on a comp’s own website', () => {
    const html = `<a href="#entry">x</a><a href="https://reggiebeer.com/ReggieEntry.php?CompetitionID=XVFVZT1000995">Enter</a><a href="https://reggiebeer.com/ReggieLogin.php">Login</a>`
    expect(findReggieLink(html)).toBe('https://reggiebeer.com/ReggieWeb.php?Web=1000995')
  })
  it('null when the page has none', () => {
    expect(findReggieLink('<a href="https://reggiebeer.com/ReggieLogin.php">Login</a>')).toBeNull()
  })
})

describe('parseReggieMedals', () => {
  it('returns null when the page has no medal data (not a Reggie results page)', () => {
    expect(parseReggieMedals('<html>nothing</html>')).toBeNull()
  })
  it('reads regular medals + Best of Show, skips Heavy Medal points awards', () => {
    const rows = parseReggieMedals(PAGE)!
    expect(rows).toHaveLength(5)
    expect(rows[0]).toEqual({ place: '1', brewer: 'Alex Fakename', beerName: 'Fluffy Cloud', style: '10A: Weissbier', club: 'Wake County Brusaders (Raleigh, NC)', bos: false })
    expect(rows[1].beerName).toBe('Don\'t "Hate" Me')
    expect(rows.filter((r) => r.bos).map((r) => r.place)).toEqual(['1', '2'])
  })
  it('an empty medal list (results not posted yet) parses to zero rows, not null', () => {
    expect(parseReggieMedals('<script>var aaReggieMedals=[ // comment\n];</script>')).toEqual([])
  })
  it('feeds clubFindings: club rows only, numeric places mapped, BOS runner-up dropped', () => {
    const f = clubFindings(parseReggieMedals(PAGE)!)
    expect(f.map((x) => [x.brewer, x.result])).toEqual([
      ['Alex Fakename', 'gold'], ['Casey Example', 'bronze'], ['Alex Fakename', 'bos'],
    ])
  })
})
