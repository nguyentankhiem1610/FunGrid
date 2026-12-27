import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, FlaskConical, Moon, Skull, Sun, Vote } from 'lucide-react'
import type { GameViewProps } from '../../core/types'
import { Avatar, Button } from '../../components/ui'
import { ChatBox } from '../../components/ChatBox'
import { Timer } from '../../components/Timer'
import { sfx } from '../../lib/audio'
import { SKIP, type Action, type Phase, type Priv, type Pub, type Role } from './logic'

export const ROLES: Record<Role, { name: string; icon: string; color: string; hint: string }> = {
  wolf: { name: 'Ma Sói', icon: '🐺', color: 'var(--color-chili)', hint: 'Mỗi đêm cùng bầy chọn một người để cắn.' },
  villager: { name: 'Dân Làng', icon: '🧑‍🌾', color: 'var(--color-mai)', hint: 'Lắng nghe, suy luận và treo cổ đúng Sói.' },
  seer: { name: 'Tiên Tri', icon: '🔮', color: 'var(--color-khe)', hint: 'Mỗi đêm soi một người xem có phải Sói không.' },
  guard: { name: 'Bảo Vệ', icon: '🛡️', color: 'var(--color-sky)', hint: 'Mỗi đêm che chở một người, không trùng hai đêm liền.' },
  witch: { name: 'Phù Thủy', icon: '🧪', color: 'var(--color-jade)', hint: 'Có một bình cứu và một bình độc, mỗi bình dùng một lần.' },
  hunter: { name: 'Thợ Săn', icon: '🏹', color: 'var(--color-sen)', hint: 'Khi chết được bắn theo một người.' },
}

const TITLES: Record<Phase, string> = {
  roles: 'Xem vai bí mật', night: 'Đêm', witch: 'Phù Thủy thức giấc', dawn: 'Trời sáng', hunter: 'Phát súng cuối',
  day: 'Thảo luận', vote: 'Bỏ phiếu treo cổ', verdict: 'Phán quyết', over: 'Hết ván',
}

export default function Board({ pub, priv, me, isHost, players, send }: GameViewProps<Pub, Priv, Action>) {
  const [showRole, setShowRole] = useState(true)
  const [poisoning, setPoisoning] = useState(false)
  const mine = pub.players.find((p) => p.uid === me)
  const dead = !!mine && !mine.alive
  const role = priv?.role
  const dark = ['roles', 'night', 'witch'].includes(pub.phase)
  const nameOf = (uid: string | null | undefined) => pub.players.find((p) => p.uid === uid)?.name ?? '?'
  const messages = useMemo(
    () => [...pub.messages, ...(priv?.messages ?? [])].sort((a, b) => Number(a.id) - Number(b.id)),
    [pub.messages, priv?.messages],
  )

  useEffect(() => {
    setPoisoning(false)
    if (pub.phase === 'night') sfx.night()
    else if (pub.phase === 'dawn' || pub.phase === 'verdict') (pub.deaths.length ? sfx.bad : sfx.good)()
    else if (pub.phase === 'vote') sfx.turn()
    else if (pub.phase === 'over') ((pub.winner === 'wolves') === (role === 'wolf') ? sfx.win : sfx.lose)()
  }, [pub.phase, pub.day])

  const acts = !dead && role !== undefined
  const nightTurn = acts && pub.phase === 'night' && ['wolf', 'seer', 'guard'].includes(role!) && !(role === 'seer' && priv?.pick)
  const targetable = (uid: string): Action | null => {
    const p = pub.players.find((x) => x.uid === uid)
    if (!p?.alive) return null
    if (pub.phase === 'hunter' && pub.hunter === me) return { type: 'shoot', uid }
    if (!acts) return null
    if (nightTurn) {
      if (role === 'wolf' && priv!.wolves.includes(uid)) return null
      if (role === 'seer' && uid === me) return null
      if (role === 'guard' && uid === priv!.guardLast) return null
      return { type: 'target', uid }
    }
    if (pub.phase === 'witch' && poisoning && uid !== me) return { type: 'poison', uid }
    if (pub.phase === 'vote') return { type: 'vote', uid }
    return null
  }

  const prompt = () => {
    if (pub.phase === 'over') return pub.winner === 'wolves' ? 'Phe Sói chiến thắng!' : 'Phe Dân Làng chiến thắng!'
    if (pub.phase === 'hunter') return pub.hunter === me ? 'Chọn một người để bắn theo' : `${nameOf(pub.hunter)} đang ngắm bắn...`
    if (pub.phase === 'dawn' || pub.phase === 'verdict')
      return pub.deaths.length ? `${pub.deaths.map(nameOf).join(' và ')} đã chết` : pub.phase === 'dawn' ? 'Đêm qua bình yên' : 'Không ai bị treo cổ'
    if (!mine) return 'Bạn đang xem'
    if (dead) return 'Bạn đã chết. Hãy theo dõi trong im lặng.'
    if (pub.phase === 'roles') return 'Ghi nhớ vai của bạn'
    if (pub.phase === 'night') {
      if (role === 'wolf') return priv?.pick ? `Bạn chọn cắn ${nameOf(priv.pick)}` : 'Chọn một người để cắn'
      if (role === 'seer') return priv?.pick ? 'Đã soi xong' : 'Chọn một người để soi'
      if (role === 'guard') return priv?.pick ? `Đang bảo vệ ${nameOf(priv.pick)}` : 'Chọn một người để bảo vệ'
      return 'Bạn đang ngủ say...'
    }
    if (pub.phase === 'witch') return role === 'witch' ? (poisoning ? 'Chọn người uống thuốc độc' : 'Bạn muốn dùng thuốc không?') : 'Bạn đang ngủ say...'
    if (pub.phase === 'vote') return pub.votes[me] ? 'Đã bỏ phiếu, bạn vẫn đổi được' : 'Chọn người bị treo cổ'
    return 'Ai là Sói?'
  }

  const tally = (uid: string) => Object.values(pub.phase === 'night' ? (priv?.wolfVotes ?? {}) : pub.phase === 'day' ? {} : pub.votes).filter((v) => v === uid).length

  return (
    <div className="grid min-h-0 flex-1 content-start gap-3 lg:grid-cols-[1fr_21rem] lg:content-stretch">
      <div className={`flex flex-col gap-4 rounded-3xl p-3 transition-colors duration-1000 sm:p-5 ${dark ? 'bg-[#141a3a]' : 'bg-[#2c6f86]'}`}>
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-ink/60">
            {pub.phase === 'vote' ? <Vote /> : dark ? <Moon className="text-khe" /> : <Sun className="text-mai" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base sm:text-xl">{TITLES[pub.phase]}{pub.phase === 'night' || pub.phase === 'day' ? ` ${pub.day}` : ''}</h2>
            <p role="status" className="text-sm sm:text-base">{prompt()}</p>
          </div>
          <Timer deadline={pub.deadline} total={pub.total} alarm={pub.phase === 'vote' || nightTurn} />
        </div>

        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
          {pub.players.map((p) => {
            const action = targetable(p.uid)
            const chosen = (pub.phase === 'vote' && pub.votes[me] === p.uid) || (nightTurn && priv?.pick === p.uid)
            const shown = pub.revealed[p.uid] ?? (priv?.wolves.includes(p.uid) ? 'wolf' : undefined)
            const seen = priv?.seerLog.find((x) => x.uid === p.uid)
            const count = tally(p.uid)
            return (
              <motion.li key={p.uid} layout>
                <button
                  type="button"
                  disabled={!action}
                  aria-pressed={chosen}
                  onClick={() => {
                    if (!action) return
                    send(action)
                    setPoisoning(false)
                  }}
                  className={`relative flex min-h-32 w-full flex-col items-center gap-1 rounded-2xl p-2 pt-3 text-center transition disabled:cursor-default ${chosen ? 'bg-chili text-ink' : action ? 'bg-ink/45 hover:bg-ink/80' : 'bg-ink/45'} ${action ? 'ring-2 ring-cream/60' : ''}`}
                >
                  <span className="relative">
                    <Avatar avatar={p.avatar} size={48} dim={!p.alive || !players[p.uid]?.online} />
                    {!p.alive && <Skull aria-label="đã chết" className="absolute -right-2 -bottom-1 rounded-full bg-ink p-0.5 text-cream" size={24} />}
                  </span>
                  <span className="max-w-full truncate text-sm font-semibold">{p.name}{p.uid === me && ' (bạn)'}</span>
                  {shown && <span className="text-xs font-semibold" style={{ color: chosen ? undefined : ROLES[shown].color }}>{ROLES[shown].icon} {ROLES[shown].name}</span>}
                  {seen && !shown && <span className={`text-xs font-extrabold ${seen.wolf ? 'text-chili' : 'text-jade'}`}>{seen.wolf ? 'Là Sói!' : 'Không phải Sói'}</span>}
                  {count > 0 && (
                    <motion.span key={count} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-mai text-sm font-extrabold text-ink" aria-label={`${count} phiếu`}>{count}</motion.span>
                  )}
                </button>
              </motion.li>
            )
          })}
        </ul>

        <div className="flex flex-wrap items-center justify-center gap-2 empty:hidden">
          {pub.phase === 'witch' && role === 'witch' && !dead && priv?.witch && !priv.witch.done && (
            <>
              <p className="w-full text-center">
                {priv.witch.healed ? `Bạn đã cứu ${nameOf(priv.witch.victim)}` : priv.witch.heal ? (priv.witch.victim ? <><b>{nameOf(priv.witch.victim)}</b> bị Sói cắn</> : 'Đêm nay Sói không cắn ai') : 'Bạn đã hết thuốc cứu'}
              </p>
              {priv.witch.heal && priv.witch.victim && <Button tone="jade" onClick={() => send({ type: 'heal' })}><FlaskConical size={18} /> Cứu người này</Button>}
              {priv.witch.poison && <Button tone="danger" onClick={() => setPoisoning(!poisoning)}><Skull size={18} /> {poisoning ? 'Thôi, không đầu độc' : 'Dùng thuốc độc'}</Button>}
              <Button tone="quiet" onClick={() => send({ type: 'witchDone' })}>Xong</Button>
            </>
          )}
          {pub.phase === 'vote' && acts && <Button tone={pub.votes[me] === SKIP ? 'mai' : 'quiet'} onClick={() => send({ type: 'vote', uid: SKIP })}>Không treo ai{tally(SKIP) ? ` (${tally(SKIP)})` : ''}</Button>}
          {pub.phase === 'hunter' && pub.hunter === me && <Button tone="quiet" onClick={() => send({ type: 'shoot', uid: SKIP })}>Không bắn</Button>}
          {pub.phase === 'day' && acts && (
            <Button tone="quiet" disabled={!!pub.votes[me]} onClick={() => send({ type: 'skipTalk' })}>
              Bỏ phiếu sớm ({Object.keys(pub.votes).length}/{Math.floor(pub.players.filter((p) => p.alive && players[p.uid]?.online).length / 2) + 1})
            </Button>
          )}
          {pub.phase === 'over' && (isHost ? <Button onClick={() => send({ type: 'again' })}>Chơi ván mới</Button> : <p>Chờ chủ phòng mở ván mới</p>)}
        </div>

        {role && (
          <button type="button" onClick={() => setShowRole(!showRole)} aria-expanded={showRole} className="mt-auto flex min-h-16 items-center gap-3 rounded-2xl bg-ink/70 p-3 text-left">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={String(showRole)} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} exit={{ rotateY: 90 }} transition={{ duration: 0.15 }}
                className="grid size-12 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: showRole ? ROLES[role].color : 'var(--color-raised)' }}>
                {showRole ? ROLES[role].icon : '?'}
              </motion.span>
            </AnimatePresence>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold">{showRole ? ROLES[role].name : 'Vai của bạn đang được che'}</span>
              <span className="block text-sm text-mist">{showRole ? ROLES[role].hint : 'Chạm để xem'}</span>
            </span>
            {showRole ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        )}
        <p className="text-center text-xs text-cream/70">
          {(Object.entries(pub.roleCounts) as [Role, number][]).map(([r, n]) => `${n} ${ROLES[r].name}`).join(', ')}
        </p>
      </div>

      <ChatBox
        messages={messages}
        me={me}
        onSend={(t) => send({ type: 'chat', text: t })}
        disabled={!priv?.chat}
        label="Trò chuyện trong làng"
        placeholder={priv?.chat === 'wolves' ? 'Chat riêng của bầy Sói' : priv?.chat === 'dead' ? 'Chat của người đã chết' : priv?.chat ? 'Nói với cả làng' : 'Ban đêm phải im lặng'}
        className="h-72 lg:h-[calc(100dvh-6rem)]"
      />
    </div>
  )
}
