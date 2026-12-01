import {afterEach,beforeEach,expect,it,vi} from "vitest";
const mocks=vi.hoisted(()=>({user:{id:"owner"} as {id:string}|null,allowed:true,from:vi.fn(),ticket:vi.fn(),existing:vi.fn()}));
vi.mock("@/lib/supabase/server",()=>({createServerSupabaseClient:async()=>({auth:{getUser:async()=>({data:{user:mocks.user}})}}),createServiceSupabaseClient:()=>({from:mocks.from})}));
vi.mock("@/lib/courses/access",()=>({canManageCourse:async()=>mocks.allowed}));
vi.mock("@/lib/courses/hosted-video",()=>({hostedUploadTicket:mocks.ticket,hostedUploadStatus:vi.fn()}));
import {POST} from "@/app/api/courses/media/route";
const id="37fc22f0-b065-4e13-bdd5-02852c3f950b";
function request(){return new Request("https://academy.solvaone.co.ke/api/courses/media",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({courseId:id,lessonId:id,name:"compressed.mp4",size:350000000,type:"video/mp4",resumeUploadId:id})});}
let uploads:Record<string,ReturnType<typeof vi.fn>>;
beforeEach(()=>{
 vi.clearAllMocks();vi.stubEnv("ACADEMY_VIDEO_PROVIDER","hostafrica");mocks.allowed=true;mocks.user={id:"owner"};
 uploads={};for(const method of ["select","eq","gt","order","limit","insert"])uploads[method]=vi.fn(()=>uploads);
 uploads.maybeSingle=mocks.existing.mockResolvedValue({data:{id:"existing-ticket"},error:null});
 const lesson:Record<string,ReturnType<typeof vi.fn>>={};for(const method of ["select","eq"])lesson[method]=vi.fn(()=>lesson);
 lesson.single=vi.fn(async()=>({data:{id}}));
 mocks.from.mockImplementation((table:string)=>table==="course_lessons"?lesson:uploads);
 mocks.ticket.mockReturnValue({path:"hostafrica:existing-ticket"});
});
afterEach(()=>vi.unstubAllEnvs());
it("reuses an active ticket only after checking editing rights and the exact owner, course and class",async()=>{
 const response=await POST(request());expect(response.status).toBe(200);
 expect(await response.json()).toEqual({path:"hostafrica:existing-ticket"});
 expect(uploads.eq).toHaveBeenCalledWith("actor_id","owner");expect(uploads.eq).toHaveBeenCalledWith("course_id",id);expect(uploads.eq).toHaveBeenCalledWith("lesson_id",id);expect(uploads.eq).toHaveBeenCalledWith("status","pending");
 expect(uploads.eq).toHaveBeenCalledWith("id",id);
 expect(uploads.gt).toHaveBeenCalledWith("expires_at",expect.any(String));expect(uploads.insert).not.toHaveBeenCalled();
});
it("never exposes a ticket to a signed-out user or another course owner",async()=>{
 mocks.user=null;expect((await POST(request())).status).toBe(401);
 mocks.user={id:"other"};mocks.allowed=false;expect((await POST(request())).status).toBe(403);expect(mocks.from).not.toHaveBeenCalled();
});
it("fails closed when the previous upload cannot be checked",async()=>{
 mocks.existing.mockResolvedValue({data:null,error:{message:"connection failed"}});
 expect((await POST(request())).status).toBe(503);expect(mocks.ticket).not.toHaveBeenCalled();expect(uploads.insert).not.toHaveBeenCalled();
});
