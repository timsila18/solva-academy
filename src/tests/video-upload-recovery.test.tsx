import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen,waitFor,fireEvent} from "@testing-library/react";
const mocks=vi.hoisted(()=>({refresh:vi.fn()}));
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:mocks.refresh})}));
vi.mock("tus-js-client",()=>({Upload:vi.fn()}));
import {VideoUpload} from "@/components/courses/video-upload";
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.clearAllMocks();});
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
it("does not reserve an upload or leave the form locked when the compressor is stopped",async()=>{
 const close=vi.fn();vi.spyOn(window,"open").mockReturnValue({close} as unknown as Window);
 const fetchMock=vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));vi.stubGlobal("fetch",fetchMock);
 render(<VideoUpload courseId="course" lessonId="lesson"/>);
 fireEvent.click(screen.getByRole("button",{name:"Compress original"}));
 await screen.findByText(/open Start Video Compressor/);
 expect(close).toHaveBeenCalled();expect(fetchMock).toHaveBeenCalledTimes(1);
 expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:4318/health");
 expect(screen.getByRole("button",{name:"Compress original"})).toBeEnabled();
});
it("checks the helper before reserving an upload and opens the correct connected class",async()=>{
 const helper={close:vi.fn(),location:{href:""},opener:{}};vi.spyOn(window,"open").mockReturnValue(helper as unknown as Window);
 const calls:string[]=[];
 vi.stubGlobal("fetch",vi.fn(async(url:string,options?:RequestInit)=>{
  calls.push(url);
  if(url.endsWith("/health"))return Response.json({application:"solva-video-compressor",ready:true});
  if(options?.method==="POST")return Response.json({provider:"hostafrica",path:"hostafrica:test",course:"course",lesson:"lesson"});
  return Response.json({ready:false});
 }));
 render(<VideoUpload courseId="course" lessonId="lesson"/>);
 fireEvent.click(screen.getByRole("button",{name:"Compress original"}));
 await screen.findByText(/Choose the original in the compressor window/);
 expect(calls.slice(0,2)).toEqual(["http://127.0.0.1:4318/health","/api/courses/media"]);
 expect(helper.location.href).toContain("http://127.0.0.1:4318/?academySession=");
 expect(JSON.parse(decodeURIComponent(helper.location.href.split("#academy=")[1])).lesson).toBe("lesson");
 expect(helper.opener).toBeNull();
});
