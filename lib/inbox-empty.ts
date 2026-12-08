/**
 * 빈 알림함에 무엇이라고 말할지 (검사 #130·#131 P2).
 *
 * 까닭을 아는 만큼만 말한다. 알림함을 못 불러왔으면 「아직 알림이 없어요」라고 하지 않고,
 * 챙기는 공고 중 일부라도 못 불러왔으면 「지금 알려 줄 건 없어요」라고 단정하지 않는다.
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */
export type InboxMeta = { tracked: number; missing: number } | "failed";

export function inboxEmptyView(meta: InboxMeta): { title: string; body: string } {
  if (meta === "failed" || (meta.tracked > 0 && meta.missing >= meta.tracked))
    return {
      title: "알림을 불러오지 못했어요",
      body: "챙기는 공고 정보를 지금 불러오지 못했어요. 인터넷 연결을 확인하고 조금 뒤 다시 열어 주세요. 공고가 내려간 경우에도 이렇게 보일 수 있어요.",
    };
  if (meta.tracked > 0 && meta.missing > 0)
    return {
      title: "지금 보이는 알림은 없어요",
      body: "챙기는 공고 중 몇 개는 정보를 불러오지 못해서 빠졌을 수 있어요. 인터넷 연결을 확인하고 조금 뒤 다시 열어 주세요. 공고가 내려간 경우에도 이렇게 보일 수 있어요.",
    };
  if (meta.tracked > 0)
    return {
      title: "아직 알림이 없어요",
      body: "저장하거나 「신청했어요」를 누른 공고 중에 지금 알려 줄 건 없어요. 마감이 3일 안으로 다가오면 여기서 알려드려요. 마감 없이 아무 때나 되는 공고나 이미 끝난 공고는 알림이 안 와요.",
    };
  return {
    title: "아직 알림이 없어요",
    body: "공고를 저장하거나 신청한 뒤 「신청했어요」를 눌러 두면, 마감 3일 전에 여기서 알려드려요.",
  };
}
