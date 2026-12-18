import {useState} from "react";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {CrownsOriginalArtwork} from "./CrownsOriginalArtwork";
import {shareAppLink,shareArtworkFiles} from "../../app/nativeShare";
vi.mock("../../app/nativeShare",()=>({shareArtworkFiles:vi.fn(),shareAppLink:vi.fn()}));
const front="https://example.test/front.png?token=private";
const back="https://example.test/back.png?token=private";
function Fixture(){
 const [face,setFace]=useState<"front"|"back">("front");
 return <CrownsOriginalArtwork title="Card" face={face} frontSrc={front} backSrc={back} onFaceChange={setFace} onReturn={vi.fn()}/>;
}
const oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL;
beforeEach(()=>{
 URL.createObjectURL=vi.fn(()=> "blob:test-image");
 URL.revokeObjectURL=vi.fn();
 vi.stubGlobal("fetch",vi.fn(async(source:string)=>({ok:true,blob:async()=>new Blob([source===front?"front bytes":"back bytes"],{type:"image/png"})})));
 vi.mocked(shareArtworkFiles).mockReset().mockResolvedValue("shared");
});
afterEach(()=>{cleanup();URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke;vi.unstubAllGlobals();});
it("prepares only the current side, shares actual image bytes and revokes downloads on switch",async()=>{
 render(<Fixture/>);
 const button=screen.getByRole("button",{name:"Share image"});
 await waitFor(()=>expect(button).toBeEnabled());
 expect(screen.getByRole("link",{name:"Save image"})).toHaveAttribute("download","Card - front.png");
 expect(screen.getByRole("img",{name:"Card — front original artwork"})).toHaveAttribute("src","blob:test-image");
 expect(fetch).toHaveBeenCalledTimes(1);
 fireEvent.click(button);
 await waitFor(()=>expect(shareArtworkFiles).toHaveBeenCalledTimes(1));
 const file=vi.mocked(shareArtworkFiles).mock.calls[0]![0][0]!;
 expect(file.name).toBe("Card - front.png");
 expect(file.size).toBe("front bytes".length);
 await waitFor(()=>expect(screen.getByRole("button",{name:"Back"})).toBeEnabled());
 fireEvent.click(screen.getByRole("button",{name:"Back"}));
 await waitFor(()=>expect(screen.getByRole("link",{name:"Save image"})).toHaveAttribute("download","Card - back.png"));
 expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-image");
 fireEvent.click(screen.getByRole("button",{name:"Share image"}));
 await waitFor(()=>expect(shareArtworkFiles).toHaveBeenCalledTimes(2));
 const backFile=vi.mocked(shareArtworkFiles).mock.calls[1]![0][0]!;
 expect(backFile.name).toBe("Card - back.png");
 expect(backFile.size).toBe("back bytes".length);
 expect(fetch).toHaveBeenCalledTimes(2);
});
it("offers a local save when the native sheet cannot share files",async()=>{
 vi.mocked(shareArtworkFiles).mockResolvedValue("unavailable");
 render(<Fixture/>);
 await waitFor(()=>expect(screen.getByRole("button",{name:"Share image"})).toBeEnabled());
 fireEvent.click(screen.getByRole("button",{name:"Share image"}));
 expect(await screen.findByText(/Use Save image or touch and hold/)).toBeVisible();
 expect(screen.getByRole("link",{name:"Save image"})).toHaveAttribute("href","blob:test-image");
});

it("shares the unchanged current file together with the official name and catalog link",async()=>{
 const url="/crowns/gallery?card=14&edition=28";
 const title="2026 CROWNS Nova Base Card Gold";
 vi.mocked(shareAppLink).mockResolvedValue("shared");
 render(<CrownsOriginalArtwork title="Card" shareCard={{title,url}} face="back" frontSrc={front} backSrc={back} onFaceChange={vi.fn()} onReturn={vi.fn()}/>);
 const button=screen.getByRole("button",{name:"Share card"});
 await waitFor(()=>expect(button).toBeEnabled());
 fireEvent.click(button);
 await waitFor(()=>expect(shareAppLink).toHaveBeenCalledWith(expect.objectContaining({title,url,text:title+" — See more about this card on The HQ.",files:[expect.any(File)]})));
 const request=vi.mocked(shareAppLink).mock.calls[0]![0];
 expect(request.files?.[0]?.size).toBe("back bytes".length);
 expect(JSON.stringify(request)).not.toContain("token=private");
 expect(screen.getByRole("button",{name:"Share image"})).toBeVisible();
});

it("does not start a separate remote image download while preparing the original",async()=>{
 let resolve!: (value:{ok:boolean;blob:()=>Promise<Blob>})=>void;
 vi.mocked(fetch).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}) as Promise<Response>);
 render(<Fixture/>);
 expect(screen.queryByRole("img",{name:"Card — front original artwork"})).not.toBeInTheDocument();
 expect(fetch).toHaveBeenCalledTimes(1);
 resolve({ok:true,blob:async()=>new Blob(["front bytes"],{type:"image/png"})});
 expect(await screen.findByRole("img",{name:"Card — front original artwork"})).toHaveAttribute("src","blob:test-image");
 expect(fetch).toHaveBeenCalledTimes(1);
});
it("retains direct artwork access when preparing share bytes fails",async()=>{
 vi.mocked(fetch).mockRejectedValueOnce(new Error("fetch failed"));
 render(<Fixture/>);
 expect(await screen.findByRole("img",{name:"Card — front original artwork"})).toHaveAttribute("src",front);
 expect(screen.getByRole("button",{name:"Share image"})).toBeDisabled();
 expect(screen.getByRole("button",{name:"Retry"})).toBeVisible();
});
