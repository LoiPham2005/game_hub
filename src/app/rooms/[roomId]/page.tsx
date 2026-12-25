import { GameRoom } from "@/components/games/game-room";

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <GameRoom key={roomId} roomId={roomId} />;
}
