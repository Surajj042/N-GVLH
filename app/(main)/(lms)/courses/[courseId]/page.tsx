import { getCourseWithPublishedChapters } from "@/lib/actions/course.action";
import { recordCoursePurchaseFromSession, stripe } from "@/lib/stripe";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const CourseIdPage = async ({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ session_id?: string }>;
}) => {
  const { courseId } = await params;
  const { session_id: sessionId } = await searchParams;

  if (sessionId) {
    const { userId } = await auth();
    if (userId) {
      try {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (
          session.payment_status === "paid" &&
          session.metadata?.userId === userId &&
          session.metadata?.courseId === courseId
        ) {
          await recordCoursePurchaseFromSession(session);
        }
      } catch (error) {
        console.error("[COURSE_ID_CHECKOUT_VERIFY]", error);
      }
    }
  }

  const course = await getCourseWithPublishedChapters(courseId);

  if (!course || !course.isPublished) {
    return redirect("/not-found");
  }

  return redirect(`/courses/${course._id}/chapters/${course.chapters[0]._id}`);
};

export default CourseIdPage;
