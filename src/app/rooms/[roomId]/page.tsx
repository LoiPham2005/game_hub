import type { Metadata } from "next";
import { GameRoom } from "@/components/games/game-room";
import { getInvite } from "./invite";

type Props = { params: Promise<{ roomId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const invite = await getInvite((await params).roomId);
  if (!invite) return {};
  // Tab trình duyệt chỉ cần tên game; lời mời dành cho người nhận link.
  return {
    title: invite.game,
    description: invite.subtitle,
    openGraph: { type: "website", title: invite.title, description: invite.subtitle },
  };
}

export default async function RoomPage({ params }: Props) {
  const { roomId } = await params;
  return <GameRoom key={roomId} roomId={roomId} />;
}
