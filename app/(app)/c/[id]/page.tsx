"use client";
import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { getConversation } from "@/lib/db";

export default function OpenConversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    getConversation(id).then(({ conv }) => conv ? router.replace(`/${conv.mode}?c=${conv.id}`) : setMissing(true));
  }, [id, router]);
  return <div className="page"><div className="empty">{missing ? "That conversation wasn't found." : "Opening…"}</div></div>;
}
