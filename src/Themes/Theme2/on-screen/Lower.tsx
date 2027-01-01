// src/pages/lower/Lower.tsx
// NOTE: the own useParams-driven fetch (selected-match, the msgpack
// lowerData/:t/:r/:m endpoint, rounds/:id/matches) and its dashboard/
// cache.tsx localStorage cache have been removed. PublicThemeRenderer
// already does the one shared fetch — and now has its own global cache,
// see publicCache.ts — and passes `tournament`/`round`/`match`/
// `totalMatches` down as props for the 'Lower' view.
import React from "react";
import { cdnImg, siteImg } from '../../shared/cdnImage';

// Same map pictures Theme2's Schedule uses (off-screen/Schedule.tsx).
const getMapImage = (mapName?: string): string | null => {
  switch (mapName?.toLowerCase()) {
    case "erangel": return siteImg("/schedulePic/erag.avif");
    case "miramar": return siteImg("/schedulePic/miramar.avif");
    case "sanhok": return siteImg("/schedulePic/sanhok.jpg");
    case "rondo": return siteImg("/schedulePic/rondo1.avif");
    case "bermuda": return "https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761360885/bermuda_axt2w0.jpg";
    case "alpine": return "https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361515/alpine_wfchbf.jpg";
    case "nexterra": return "https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/nexterra_v0ivox.jpg";
    case "purgatory": return "https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/purgatory1_frijhy.jpg";
    case "kalahari": return "https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/kalahari_jrhc4o.jpg";
    default: return null;
  }
};

interface Tournament {
  _id: string;
  tournamentName: string;
  torLogo?: string;
  primaryColor?: string;
  secondaryColor?: string;
  overlayBg?: string;
}
interface Round { _id: string; roundName: string; day?: string; }
interface Match { _id: string; matchName?: string; matchNo?: number; _matchNo?: number; map?: string; }

interface LowerProps {
  tournament: Tournament;
  round?: Round | null;
  match?: Match | null;                        
  totalMatches?: number;
}

export default function Lower({ tournament, round, match, totalMatches = 0 }: LowerProps) {                                                   
  const matchNumber = match?.matchNo ?? match?._matchNo ?? "N/A";

  // Tournament name beside the logo, split into two lines by words
  // ("FOH PRO SERIES" -> "FOH PRO" / "SERIES").
  const nameWords = (tournament.tournamentName || "").trim().toUpperCase().split(/\s+/).filter(Boolean);
  const splitAt = Math.ceil(nameWords.length / 2);
  const nameLines = [nameWords.slice(0, splitAt).join(" "), nameWords.slice(splitAt).join(" ")].filter(Boolean);
  const longestLine = Math.max(0, ...nameLines.map((l) => l.length));
  const nameFontSize = longestLine > 12 ? 28 : longestLine > 9 ? 34 : 44;

  const mapImage = getMapImage(match?.map);
  const mapName = (match?.map || "").toUpperCase();
  // shrink long map names so they fit the ~337px white area
  const mapFontSize = mapName.length > 9 ? 54 : mapName.length > 7 ? 66 : 80;

  return (
    <div style={{ position: "relative", width: "1920px", height: "1080px" }} className=" font-[AGENCYB]">

<div 
 
  className="w-[750px] h-[250px] absolute bottom-0 left-[-70px] bg-white skew-x-[30deg]">
    <div className="w-[100%] bg-yellow-300 h-[25%] absolute flex">
      <div 
      
      style={{        background: `linear-gradient(135deg, ${tournament.primaryColor}, ${tournament.secondaryColor})`,}}
      className="w-[55%] h-[100%] z-10  flex items-center justify-center">
<div className="text-white font-[AGENCYB] text-[40px] -skew-x-[30deg] relative left-[20px]">MATCH {matchNumber} / {totalMatches}</div>
        
      </div>
       <div 
      
      style={{        background: `linear-gradient(135deg, ${tournament.secondaryColor}, ${tournament.primaryColor})`,}}
      className="w-[45%] h-[100%] z-0">
        <div className="text-white font-[AGENCYB] text-[40px] -skew-x-[30deg] relative left-[30px]">{round?.roundName?.toUpperCase()}</div>
      </div>
    </div>
<div className="bg-[#171717] w-[55%] h-[100%]">

  <div className=" -skew-x-[30deg] w-[340px] h-[160px] absolute top-[70px] left-[60px] ">
    <div className="flex w-full h-full">
      <img src={cdnImg(tournament.torLogo, 'torLogo')} alt=""  className=" w-[50%] h-[100%] object-contain"/>
      {nameLines.length > 0 && (
        <div
          className="w-[50%] h-full flex flex-col justify-center pl-[10px] text-white font-[AGENCYB] leading-[1] whitespace-nowrap"
          style={{ fontSize: nameFontSize }}
        >
          {nameLines.map((line, i) => <div key={i}>{line}</div>)}
        </div>
      )}
    </div>
  </div>
 
</div>
 {/* White slanted area: from the end of the black tor-name block (55%) to the
     white panel's slanted right edge, below the 25% header strip. */}
 <div className="w-[45%] h-[75%] absolute bottom-0 left-[55%] overflow-hidden">
   {mapImage && (
     /* counter-skewed + oversized so the picture stays upright and fills the whole slanted area */
     <img
       src={mapImage}
       alt=""
       className="absolute top-0 left-[-60%] w-[220%] h-full max-w-none object-cover -skew-x-[30deg] grayscale opacity-[0.3] pointer-events-none"
     />
   )}
   <div className="absolute inset-0 flex items-center justify-center">
     <div
       className="text-black -skew-x-[30deg] font-bold leading-[1] whitespace-nowrap relative top-[6px]"
       style={{ fontFamily: "'Teko', 'AGENCYB', sans-serif", fontWeight: 700, fontSize: mapFontSize }}
     >
       {mapName}
     </div>
   </div>
 </div>
  </div>
      {/*} 
      {tournament.tournamentName && (
        <div className="text-black text-[26px] font-[AGENCYB] absolute top-[921px] left-[230px]">
        
        </div>
      )}

      <div className="w-[180px] h-[90px] relative top-[-130px] left-[200px] text-black font-[AGENCYB] text-[60px] font-bold">
        {round?.roundName?.toUpperCase()}
      </div>

      <div className="h-[90px] relative top-[-170px] left-[210px] text-black font-[AGENCYB] text-[60px] font-bold">
        
      </div>

      {tournament.torLogo && (
        <img
          src={cdnImg(tournament.torLogo, 'torLogo')}
          alt="Tournament Logo"
          style={{
            position: "absolute",
            top: "921px",
            left: "-70px",
            width: "300px",
            height: "150px",
            objectFit: "contain",
          }}
        />
      )}*/}
    </div>
  );
}