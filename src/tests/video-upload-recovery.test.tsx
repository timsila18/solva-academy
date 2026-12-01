import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen,waitFor,fireEvent,act} from "@testing-library/react";
const mocks=vi.hoisted(()=>{const refresh=vi.fn();return {refresh,router:{refresh}};});
vi.mock("next/navigation",()=>({useRouter:()=>mocks.router}));
vi.mock("tus-js-client",()=>({Upload:vi.fn()}));
import {VideoUpload} from "@/components/courses/video-upload";
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();vi.clearAllMocks();vi.useRealTimers();});
it("recovers and attaches an earlier completed private upload after reopening the class",async()=>{
 const calls:{url:string;options?:RequestInit}[]=[];
 vi.stubGlobal("fetch",vi.fn(async(url:string,options?:RequestInit)=>{calls.push({url,options});return Response.json(options?.method==="PUT"?{ok:true}:{ready:true});}));
 render(<VideoUpload courseId="course" lessonId="lesson" pendingUploadId="upload"/>);
 await screen.findByText("Video saved to this class.");
 const attached=calls.find(c=>c.options?.method==="PUT");expect(JSON.parse(String(attached?.options?.body))).toEqual({courseId:"course",lessonId:"lesson",path:"hostafrica:upload"});
 expect(mocks.refresh).toHaveBeenCalled();
});
it("stops checking and shows a useful error when account access expires",async()=>{
 vi.stubGlobal("fetch",vi.fn(async()=>Response.json({error:"Sign in again to attach the video."},{status:401})));
 render(<VideoUpload courseId="course" lessonId="lesson" pendingUploadId="upload"/>);
 await screen.findByText("Sign in again to attach the video.");
 await waitFor(()=>expect(screen.getByRole("button",{name:"Compress original"})).toBeEnabled());
 expect(mocks.refresh).not.toHaveBeenCalled();
});
it("keeps watching after a temporary host outage and attaches once storage recovers",async()=>{
 vi.useFakeTimers();let checks=0;
 vi.stubGlobal("fetch",vi.fn(async(_url:string,options?:RequestInit)=>{
  if(options?.method==="PUT")return Response.json({ok:true});
  if(++checks===1)return Response.json({error:"Private video storage is unavailable."},{status:503});
  return Response.json({ready:true});
 }));
 render(<VideoUpload courseId="course" lessonId="lesson" pendingUploadId="upload"/>);
 await act(async()=>{await vi.advanceTimersByTimeAsync(1);});
 expect(screen.getByText(/Retrying automatically/)).toBeInTheDocument();
 expect(screen.getByRole("button",{name:"Compress original"})).toBeDisabled();
 await act(async()=>{await vi.advanceTimersByTimeAsync(7000);});
 expect(screen.getByText("Video saved to this class.")).toBeInTheDocument();
 expect(mocks.refresh).toHaveBeenCalledTimes(1);
});
it("does not reserve an upload or leave the form locked when the compressor is stopped",async()=>{
 vi.useFakeTimers();
 const close=vi.fn();vi.spyOn(window,"open").mockReturnValue({close,location:{href:""}} as unknown as Window);
 const fetchMock=vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));vi.stubGlobal("fetch",fetchMock);
 render(<VideoUpload courseId="course" lessonId="lesson"/>);
 fireEvent.click(screen.getByRole("button",{name:"Compress original"}));
 await act(async()=>{await vi.advanceTimersByTimeAsync(10001);});
 expect(screen.getByText(/open the Solva Video Compressor desktop shortcut/)).toBeInTheDocument();
 expect(close).toHaveBeenCalled();expect(fetchMock).not.toHaveBeenCalled();
 expect(screen.getByRole("button",{name:"Compress original"})).toBeEnabled();
});
it("checks the helper before reserving an upload and opens the correct connected class",async()=>{
 const helper={close:vi.fn(),location:{href:""},postMessage:vi.fn()};vi.spyOn(window,"open").mockReturnValue(helper as unknown as Window);
 const calls:string[]=[];
 vi.stubGlobal("fetch",vi.fn(async(url:string,options?:RequestInit)=>{
  calls.push(url);
  if(options?.method==="POST")return Response.json({provider:"hostafrica",path:"hostafrica:test",course:"course",lesson:"lesson"});
  return Response.json({ready:false});
 }));
 render(<VideoUpload courseId="course" lessonId="lesson"/>);
 fireEvent.click(screen.getByRole("button",{name:"Compress original"}));
 const session=new URL(helper.location.href).searchParams.get("academySession");
 const ready=(origin:string,source:unknown,token:unknown)=>{
  const event=new MessageEvent("message",{origin,data:{type:"solva-compressor-ready",session:token}});
  Object.defineProperty(event,"source",{value:source});fireEvent(window,event);
 };
 ready("https://attacker.example",helper,session);
 ready("http://127.0.0.1:4318",window,session);
 ready("http://127.0.0.1:4318",helper,"wrong-session");
 expect(calls).toEqual([]);
 ready("http://127.0.0.1:4318",helper,session);
 await waitFor(()=>expect(helper.postMessage).toHaveBeenCalled());
 const connected=new MessageEvent("message",{origin:"http://127.0.0.1:4318",data:{type:"solva-compressor-connected",session}});
 Object.defineProperty(connected,"source",{value:helper});fireEvent(window,connected);
 await screen.findByText(/Choose the original in the compressor window/);
 expect(calls[0]).toEqual("/api/courses/media");
 expect(helper.location.href).toContain("http://127.0.0.1:4318/?academySession=");
 expect(helper.postMessage.mock.calls[0][0].destination.lesson).toBe("lesson");
 expect(helper.postMessage.mock.calls[0][1]).toBe("http://127.0.0.1:4318");
 expect(helper.location.href).not.toContain("#academy=");
});
