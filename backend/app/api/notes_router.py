"""Reflect.app-inspired Per-Trade Notes, Daily Market Reflections & Backlinks API."""
import json
import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.app.auth.dependencies import get_current_user
from backend.app.database import get_db
from backend.app.models.options_models import OptionsPortfolio, OptionTrade
from backend.app.models.reflect_notes import DailyReflection, TradeNote
from backend.app.models.trade import Trade
from backend.app.models.user import User

IST = ZoneInfo("Asia/Kolkata")
UTC = ZoneInfo("UTC")

router = APIRouter(prefix="/api/notes", tags=["Reflect Notes & Reflections"])

VALID_SCOPES = {"OPTIONS", "EQUITY", "ORDER"}
VALID_EMOTIONS = {"DISCIPLINED", "PATIENT", "FOMO", "GREED", "FEAR", "OVERCONFIDENT"}

TAG_REGEX = re.compile(r"(?<!\w)#([a-zA-Z0-9_-]{1,40})")
LINK_REGEX = re.compile(r"\[\[([^\[\]]{1,80})\]\]")


def _sanitize_text(value: Optional[str], max_len: int) -> str:
    if not value:
        return ""
    cleaned = value.replace("\x00", "").strip()
    return cleaned[:max_len]


def _extract_tags(text: str, extra_tags: Optional[List[str]] = None) -> List[str]:
    seen = set()
    result: List[str] = []
    for match in TAG_REGEX.findall(text or ""):
        norm = f"#{match.lower()}"
        if norm not in seen:
            seen.add(norm)
            result.append(norm)
    for raw in extra_tags or []:
        t = (raw or "").strip().lower()
        if not t:
            continue
        if not t.startswith("#"):
            t = f"#{t}"
        t = re.sub(r"[^a-z0-9_#-]", "", t)
        if len(t) > 1 and t not in seen:
            seen.add(t)
            result.append(t)
    return result


def _extract_links(text: str) -> List[str]:
    seen = set()
    result: List[str] = []
    for match in LINK_REGEX.findall(text or ""):
        norm = match.strip()
        if norm and norm not in seen:
            seen.add(norm)
            result.append(norm)
    return result


def _parse_json_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


def _validate_date(date_str: str) -> str:
    try:
        parsed = datetime.strptime(date_str.strip(), "%Y-%m-%d")
        return parsed.strftime("%Y-%m-%d")
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reflection_date format. Expected YYYY-MM-DD.",
        )


def _to_ist_date_str(dt: Optional[datetime]) -> Optional[str]:
    if not dt:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(IST).strftime("%Y-%m-%d")


def _serialize_trade_note(note: TradeNote) -> Dict[str, Any]:
    return {
        "id": note.id,
        "user_id": note.user_id,
        "trade_scope": note.trade_scope,
        "trade_ref_id": note.trade_ref_id,
        "symbol": note.symbol,
        "note_text": note.note_text,
        "tags": _parse_json_list(note.tags),
        "links": _parse_json_list(note.links),
        "emotion_tag": note.emotion_tag,
        "created_at": note.created_at.isoformat() if note.created_at else None,
        "updated_at": note.updated_at.isoformat() if note.updated_at else None,
    }


def _serialize_reflection(ref: DailyReflection) -> Dict[str, Any]:
    return {
        "id": ref.id,
        "user_id": ref.user_id,
        "reflection_date": ref.reflection_date,
        "title": ref.title,
        "content": ref.content,
        "mood_or_discipline_tag": ref.mood_or_discipline_tag,
        "tags": _parse_json_list(ref.tags),
        "links": _parse_json_list(ref.links),
        "created_at": ref.created_at.isoformat() if ref.created_at else None,
        "updated_at": ref.updated_at.isoformat() if ref.updated_at else None,
    }


def _get_trades_on_ist_date(db: Session, user_id: int, date_str: str) -> List[Dict[str, Any]]:
    """Return user's executed Options and Equity trades on the given IST YYYY-MM-DD date."""
    trades_out: List[Dict[str, Any]] = []
    # Options closed trades
    opt_portfolio = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == user_id).first()
    if opt_portfolio:
        opt_trades = (
            db.query(OptionTrade)
            .filter(OptionTrade.portfolio_id == opt_portfolio.id)
            .order_by(desc(OptionTrade.exit_time))
            .limit(200)
            .all()
        )
        for tr in opt_trades:
            if _to_ist_date_str(tr.exit_time) == date_str or _to_ist_date_str(tr.entry_time) == date_str:
                trades_out.append({
                    "scope": "OPTIONS",
                    "ref_id": str(tr.id),
                    "symbol": tr.symbol,
                    "pnl": round(float(tr.realized_pnl or 0.0), 2),
                    "return_pct": round(float(tr.return_pct or 0.0), 2),
                    "reason": tr.exit_reason,
                    "time": tr.exit_time.isoformat() if tr.exit_time else None,
                })

    # Equity trades
    eq_trades = (
        db.query(Trade)
        .filter(Trade.user_id == user_id)
        .order_by(desc(Trade.executed_at))
        .limit(200)
        .all()
    )
    for tr in eq_trades:
        if _to_ist_date_str(tr.executed_at) == date_str:
            trades_out.append({
                "scope": "EQUITY",
                "ref_id": str(tr.id),
                "symbol": tr.symbol,
                "side": tr.side,
                "pnl": round(float(tr.realized_pnl or 0.0), 2),
                "reason": tr.trade_notes or tr.side,
                "time": tr.executed_at.isoformat() if tr.executed_at else None,
            })

    return trades_out


def _query_backlinks(
    db: Session,
    user_id: int,
    target: str,
    exclude_reflection_date: Optional[str] = None,
    extra_symbols: Optional[List[str]] = None,
) -> Dict[str, List[Dict[str, Any]]]:
    """Find all trade_notes and daily_reflections for user_id matching [[target]], #tag, or symbol."""
    t_norm = target.strip().lower()
    is_tag_query = t_norm.startswith("#")
    extra_syms_norm = {s.lower() for s in (extra_symbols or []) if s}

    all_notes = (
        db.query(TradeNote)
        .filter(TradeNote.user_id == user_id)
        .order_by(desc(TradeNote.updated_at))
        .all()
    )
    matched_notes = []
    for n in all_notes:
        tags = [tg.lower() for tg in _parse_json_list(n.tags)]
        links = [lk.lower() for lk in _parse_json_list(n.links)]
        sym = (n.symbol or "").lower()
        body = (n.note_text or "").lower()
        hit = False
        if is_tag_query:
            hit = t_norm in tags
        else:
            hit = (
                t_norm in links
                or t_norm in sym
                or f"[[{t_norm}]]" in body
                or (sym and sym in extra_syms_norm)
            )
        if hit:
            matched_notes.append(_serialize_trade_note(n))

    all_refs = (
        db.query(DailyReflection)
        .filter(DailyReflection.user_id == user_id)
        .order_by(desc(DailyReflection.reflection_date))
        .all()
    )
    matched_refs = []
    for r in all_refs:
        if exclude_reflection_date and r.reflection_date == exclude_reflection_date:
            continue
        tags = [tg.lower() for tg in _parse_json_list(r.tags)]
        links = [lk.lower() for lk in _parse_json_list(r.links)]
        body = (r.content or "").lower()
        title = (r.title or "").lower()
        hit = False
        if is_tag_query:
            hit = t_norm in tags
        else:
            hit = (
                t_norm in links
                or f"[[{t_norm}]]" in body
                or t_norm in title
                or (t_norm == r.reflection_date.lower())
            )
        if hit:
            matched_refs.append(_serialize_reflection(r))

    return {"trade_notes": matched_notes, "reflections": matched_refs}


class TradeNoteUpsertRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=64)
    note_text: str = Field(default="", max_length=8000)
    tags: Optional[List[str]] = None
    emotion_tag: Optional[str] = Field(default=None, max_length=32)


class DailyReflectionUpsertRequest(BaseModel):
    title: str = Field(default="", max_length=200)
    content: str = Field(default="", max_length=20000)
    mood_or_discipline_tag: str = Field(default="Disciplined", max_length=50)
    tags: Optional[List[str]] = None


@router.get("/trades")
def list_trade_notes(
    scope: Optional[str] = Query(default=None),
    symbol: Optional[str] = Query(default=None),
    tag: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all per-trade notes for current_user with fast scope:ref_id lookup map."""
    query = db.query(TradeNote).filter(TradeNote.user_id == current_user.id)
    if scope:
        norm_scope = scope.upper().strip()
        if norm_scope not in VALID_SCOPES:
            raise HTTPException(status_code=400, detail="Invalid trade_scope.")
        query = query.filter(TradeNote.trade_scope == norm_scope)
    if symbol:
        query = query.filter(TradeNote.symbol.ilike(f"%{symbol.strip()}%"))

    rows = query.order_by(desc(TradeNote.updated_at)).all()
    notes_list = [_serialize_trade_note(r) for r in rows]

    if tag:
        norm_tag = tag.strip().lower()
        if not norm_tag.startswith("#"):
            norm_tag = f"#{norm_tag}"
        notes_list = [n for n in notes_list if norm_tag in n["tags"]]

    if q:
        ql = q.strip().lower()
        notes_list = [
            n
            for n in notes_list
            if ql in n["note_text"].lower()
            or ql in n["symbol"].lower()
            or any(ql in t for t in n["tags"])
        ]

    notes_map = {f"{n['trade_scope']}:{n['trade_ref_id']}": n for n in notes_list}
    return {"notes": notes_list, "notes_map": notes_map}


@router.put("/trades/{trade_scope}/{trade_ref_id}")
def upsert_trade_note(
    trade_scope: str,
    trade_ref_id: str,
    payload: TradeNoteUpsertRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create or update a per-trade note isolated strictly to current_user."""
    norm_scope = trade_scope.upper().strip()
    if norm_scope not in VALID_SCOPES:
        raise HTTPException(status_code=400, detail=f"Invalid trade_scope. Must be one of {sorted(VALID_SCOPES)}")

    ref_id = _sanitize_text(trade_ref_id, 64)
    if not ref_id:
        raise HTTPException(status_code=400, detail="trade_ref_id is required.")

    symbol = _sanitize_text(payload.symbol, 64).upper()
    note_text = _sanitize_text(payload.note_text, 8000)

    emotion = None
    if payload.emotion_tag:
        e_norm = payload.emotion_tag.upper().strip()
        if e_norm not in VALID_EMOTIONS:
            raise HTTPException(status_code=400, detail=f"Invalid emotion_tag. Must be one of {sorted(VALID_EMOTIONS)}")
        emotion = e_norm

    tags = _extract_tags(note_text, payload.tags)
    links = _extract_links(note_text)

    existing = (
        db.query(TradeNote)
        .filter(
            TradeNote.user_id == current_user.id,
            TradeNote.trade_scope == norm_scope,
            TradeNote.trade_ref_id == ref_id,
        )
        .first()
    )

    if existing:
        existing.symbol = symbol
        existing.note_text = note_text
        existing.tags = json.dumps(tags)
        existing.links = json.dumps(links)
        existing.emotion_tag = emotion
        existing.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(existing)
        return _serialize_trade_note(existing)

    new_note = TradeNote(
        user_id=current_user.id,
        trade_scope=norm_scope,
        trade_ref_id=ref_id,
        symbol=symbol,
        note_text=note_text,
        tags=json.dumps(tags),
        links=json.dumps(links),
        emotion_tag=emotion,
    )
    db.add(new_note)
    db.commit()
    db.refresh(new_note)
    return _serialize_trade_note(new_note)


@router.delete("/trades/{note_id}")
def delete_trade_note(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a per-trade note only if owned by current_user."""
    note = (
        db.query(TradeNote)
        .filter(TradeNote.id == note_id, TradeNote.user_id == current_user.id)
        .first()
    )
    if not note:
        raise HTTPException(status_code=404, detail="Trade note not found.")
    db.delete(note)
    db.commit()
    return {"status": "deleted", "id": note_id}


@router.get("/reflections")
def list_daily_reflections(
    month: Optional[str] = Query(default=None, description="YYYY-MM"),
    tag: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List reflection dates (for calendar dots) and reflection summaries for current_user."""
    query = db.query(DailyReflection).filter(DailyReflection.user_id == current_user.id)
    if month:
        m = month.strip()[:7]
        query = query.filter(DailyReflection.reflection_date.like(f"{m}%"))

    rows = query.order_by(desc(DailyReflection.reflection_date)).all()
    items = [_serialize_reflection(r) for r in rows]

    if tag:
        norm_tag = tag.strip().lower()
        if not norm_tag.startswith("#"):
            norm_tag = f"#{norm_tag}"
        items = [r for r in items if norm_tag in r["tags"]]

    if q:
        ql = q.strip().lower()
        items = [
            r
            for r in items
            if ql in r["title"].lower()
            or ql in r["content"].lower()
            or any(ql in t for t in r["tags"])
        ]

    return {
        "dates": [r["reflection_date"] for r in items],
        "reflections": items,
    }


@router.get("/reflections/{reflection_date}")
def get_daily_reflection(
    reflection_date: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch reflection for an IST date + automatic backlinks + trades executed on that date."""
    date_str = _validate_date(reflection_date)
    ref = (
        db.query(DailyReflection)
        .filter(
            DailyReflection.user_id == current_user.id,
            DailyReflection.reflection_date == date_str,
        )
        .first()
    )
    trades_on_date = _get_trades_on_ist_date(db, current_user.id, date_str)
    symbols_on_date = [tr["symbol"] for tr in trades_on_date]
    backlinks = _query_backlinks(
        db,
        current_user.id,
        date_str,
        exclude_reflection_date=date_str,
        extra_symbols=symbols_on_date,
    )

    suggested_draft = None
    if ref is None and trades_on_date:
        total_pnl = round(sum(float(tr.get("pnl") or 0.0) for tr in trades_on_date), 2)
        wins = sum(1 for tr in trades_on_date if float(tr.get("pnl") or 0.0) > 0)
        win_rate = round((wins / len(trades_on_date)) * 100.0, 1)
        unique_syms = list(dict.fromkeys(symbols_on_date))[:6]
        sym_links = " ".join(f"[[{s}]]" for s in unique_syms)
        pnl_sign = "+" if total_pnl >= 0 else ""
        suggested_draft = {
            "title": f"15:15 IST Session Review — {date_str} ({pnl_sign}₹{total_pnl:.2f})",
            "mood_or_discipline_tag": "Disciplined" if total_pnl >= 0 else "Choppy Market",
            "content": (
                f"## Session Summary ({date_str})\n"
                f"- **Trades Executed:** {len(trades_on_date)} | **Win Rate:** {win_rate}% | **Net P&L:** {pnl_sign}₹{total_pnl:.2f}\n"
                f"- **Instruments:** {sym_links}\n"
                f"- **What worked:** \n"
                f"- **Mistake / Lesson:** \n"
                f"#session-review #1510-exit"
            ),
        }

    return {
        "reflection_date": date_str,
        "reflection": _serialize_reflection(ref) if ref else None,
        "suggested_draft": suggested_draft,
        "backlinks": backlinks,
        "trades_on_date": trades_on_date,
    }


@router.put("/reflections/{reflection_date}")
def upsert_daily_reflection(
    reflection_date: str,
    payload: DailyReflectionUpsertRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create or update an IST daily market reflection with auto-extracted #tags and [[links]]."""
    date_str = _validate_date(reflection_date)
    title = _sanitize_text(payload.title, 200)
    content = _sanitize_text(payload.content, 20000)
    mood = _sanitize_text(payload.mood_or_discipline_tag, 50) or "Disciplined"
    tags = _extract_tags(f"{title}\n{content}", payload.tags)
    links = _extract_links(f"{title}\n{content}")

    existing = (
        db.query(DailyReflection)
        .filter(
            DailyReflection.user_id == current_user.id,
            DailyReflection.reflection_date == date_str,
        )
        .first()
    )

    if existing:
        existing.title = title
        existing.content = content
        existing.mood_or_discipline_tag = mood
        existing.tags = json.dumps(tags)
        existing.links = json.dumps(links)
        existing.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(existing)
        return {"reflection": _serialize_reflection(existing)}

    new_ref = DailyReflection(
        user_id=current_user.id,
        reflection_date=date_str,
        title=title,
        content=content,
        mood_or_discipline_tag=mood,
        tags=json.dumps(tags),
        links=json.dumps(links),
    )
    db.add(new_ref)
    db.commit()
    db.refresh(new_ref)
    return {"reflection": _serialize_reflection(new_ref)}


@router.get("/backlinks")
def get_backlinks(
    target: str = Query(..., min_length=1, max_length=80),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return all user-owned trade notes and reflections referencing [[target]] or #tag."""
    clean_target = _sanitize_text(target, 80)
    if not clean_target:
        raise HTTPException(status_code=400, detail="target query parameter is required.")
    results = _query_backlinks(db, current_user.id, clean_target)
    return {
        "target": clean_target,
        "trade_notes": results["trade_notes"],
        "reflections": results["reflections"],
    }


@router.get("/analytics")
def get_note_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Aggregate win-rate and realized P&L across #tags and emotion_tags for current_user."""
    notes = db.query(TradeNote).filter(TradeNote.user_id == current_user.id).all()

    pnl_lookup: Dict[str, float] = {}
    opt_portfolio = db.query(OptionsPortfolio).filter(OptionsPortfolio.user_id == current_user.id).first()
    if opt_portfolio:
        for tr in db.query(OptionTrade).filter(OptionTrade.portfolio_id == opt_portfolio.id).all():
            pnl_lookup[f"OPTIONS:{tr.id}"] = float(tr.realized_pnl or 0.0)

    for tr in db.query(Trade).filter(Trade.user_id == current_user.id).all():
        pnl_lookup[f"EQUITY:{tr.id}"] = float(tr.realized_pnl or 0.0)

    tag_stats: Dict[str, Dict[str, Any]] = {}
    emotion_stats: Dict[str, Dict[str, Any]] = {}

    for n in notes:
        key = f"{n.trade_scope}:{n.trade_ref_id}"
        has_pnl = key in pnl_lookup
        pnl = pnl_lookup.get(key, 0.0)
        is_win = pnl > 0

        for tg in _parse_json_list(n.tags):
            bucket = tag_stats.setdefault(
                tg, {"tag": tg, "count": 0, "matched_trades": 0, "wins": 0, "total_pnl": 0.0}
            )
            bucket["count"] += 1
            if has_pnl:
                bucket["matched_trades"] += 1
                bucket["total_pnl"] = round(bucket["total_pnl"] + pnl, 2)
                if is_win:
                    bucket["wins"] += 1

        if n.emotion_tag:
            eb = emotion_stats.setdefault(
                n.emotion_tag,
                {"emotion": n.emotion_tag, "count": 0, "matched_trades": 0, "wins": 0, "total_pnl": 0.0},
            )
            eb["count"] += 1
            if has_pnl:
                eb["matched_trades"] += 1
                eb["total_pnl"] = round(eb["total_pnl"] + pnl, 2)
                if is_win:
                    eb["wins"] += 1

    def _finalize(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        for r in rows:
            mt = r["matched_trades"]
            r["win_rate_pct"] = round((r["wins"] / mt) * 100.0, 1) if mt > 0 else None
        return sorted(rows, key=lambda x: (-x["count"], -x["total_pnl"]))

    return {
        "total_notes": len(notes),
        "by_tag": _finalize(list(tag_stats.values())),
        "by_emotion": _finalize(list(emotion_stats.values())),
    }
