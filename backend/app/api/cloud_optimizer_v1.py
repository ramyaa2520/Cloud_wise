from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core.database import get_db

router = APIRouter(tags=["Cloud Optimizer (PostgreSQL)"])

USD_TO_INR = 84
PALETTE = ["#6385ff", "#35bba8", "#8d71e6", "#f2a73b", "#e06c75"]


class DecisionBody(BaseModel):
    status: str


def build_dashboard_payload(db: Session, range_key: str = "90d") -> dict:
    days_limit = 14 if range_key == "14d" else 30 if range_key == "30d" else 90

    all_daily = db.execute(
        text(
            """
            SELECT day::text AS day, ROUND(SUM(cost_usd), 2)::float AS cost_usd
            FROM billing_records
            GROUP BY day
            ORDER BY day ASC
            """
        )
    ).mappings().all()

    recent_30 = all_daily[-30:]
    prev_30 = all_daily[-60:-30]
    total_30_usd = sum(d["cost_usd"] for d in recent_30)
    prev_30_usd = sum(d["cost_usd"] for d in prev_30) or total_30_usd or 1.0
    spend_change_pct = round(((total_30_usd - prev_30_usd) / prev_30_usd) * 100, 1)

    total_30_inr = round(total_30_usd * USD_TO_INR)
    daily_avg_inr = round((total_30_usd / max(len(recent_30), 1)) * USD_TO_INR)
    budget_usd = 5000.0
    budget_util_pct = round((total_30_usd / budget_usd) * 100, 1)

    spend_trend = []
    if range_key == "90d":
        monthly_rows = db.execute(
            text(
                """
                SELECT to_char(day, 'YYYY-MM') AS ym, ROUND(SUM(cost_usd), 2)::float AS cost_usd
                FROM billing_records
                GROUP BY ym
                ORDER BY ym ASC
                """
            )
        ).mappings().all()
        month_names = {"09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec"}
        for idx, m in enumerate(monthly_rows):
            lakhs = round((m["cost_usd"] * USD_TO_INR) / 100000, 2)
            is_last = idx == len(monthly_rows) - 1
            spend_trend.append({
                "month": month_names.get(m["ym"][5:7], m["ym"]),
                "actual": lakhs,
                "forecast": lakhs if is_last else None,
            })
        last_actual = spend_trend[-1]["actual"] if spend_trend else 4.0
        spend_trend.append({"month": "Jan*", "actual": None, "forecast": round(last_actual * 1.04, 2)})
        spend_trend.append({"month": "Feb*", "actual": None, "forecast": round(last_actual * 1.08, 2)})
    else:
        sliced = all_daily[-days_limit:]
        avg_usd = sum(d["cost_usd"] for d in sliced) / max(len(sliced), 1)
        for idx, d in enumerate(sliced):
            lakhs = round((d["cost_usd"] * USD_TO_INR) / 100000, 3)
            is_last = idx == len(sliced) - 1
            spend_trend.append({
                "month": d["day"][5:],
                "actual": lakhs,
                "forecast": lakhs if is_last else None,
            })
        avg_lakhs = round((avg_usd * USD_TO_INR) / 100000, 3)
        for i in range(1, 6):
            spend_trend.append({"month": f"+{i}d", "actual": None, "forecast": round(avg_lakhs * (1 + i * 0.012), 3)})

    latest_day = all_daily[-1]["day"] if all_daily else "2026-12-18"
    start_30_day = recent_30[0]["day"] if recent_30 else "2026-11-19"

    service_rows = db.execute(
        text(
            """
            SELECT r.service AS name, ROUND(SUM(b.cost_usd), 2)::float AS cost_usd
            FROM billing_records b
            JOIN cloud_resources r ON r.id = b.resource_id
            WHERE b.day >= CAST(:start_day AS date)
            GROUP BY r.service
            ORDER BY cost_usd DESC
            """
        ),
        {"start_day": start_30_day},
    ).mappings().all()

    services = [
        {
            "name": s["name"],
            "amount": round(s["cost_usd"] * USD_TO_INR),
            "share": round((s["cost_usd"] / max(total_30_usd, 1.0)) * 100, 1),
            "color": PALETTE[i % len(PALETTE)],
        }
        for i, s in enumerate(service_rows)
    ]

    resource_rows = db.execute(
        text(
            """
            SELECT r.resource_uid AS id,
                   r.name,
                   r.service,
                   r.resource_type AS type,
                   r.environment AS region,
                   r.state AS status,
                   r.nominal_monthly_usd::float AS nominal_monthly_usd,
                   ROUND(AVG(CASE WHEN m.day >= CAST(:latest_day AS date) - INTERVAL '6 days' THEN m.cpu_pct END), 1)::float AS avg_cpu,
                   ROUND(AVG(CASE WHEN m.day >= CAST(:latest_day AS date) - INTERVAL '6 days' THEN m.memory_pct END), 1)::float AS avg_mem,
                   MAX(rec.issue) AS issue
            FROM cloud_resources r
            LEFT JOIN resource_metrics m ON m.resource_id = r.id
            LEFT JOIN optimization_recommendations rec ON rec.resource_id = r.id
            GROUP BY r.id
            ORDER BY r.nominal_monthly_usd DESC, r.resource_uid ASC
            """
        ),
        {"latest_day": latest_day},
    ).mappings().all()

    resources = [
        {
            "id": r["id"],
            "name": r["name"],
            "service": r["service"],
            "type": r["type"],
            "region": r["region"],
            "cpu": r["avg_cpu"] or 0.0,
            "memory": r["avg_mem"] or 0.0,
            "monthly": round(r["nominal_monthly_usd"] * USD_TO_INR),
            "status": "Running" if r["status"] == "running" else r["status"],
            "issue": r["issue"] or ("high_cpu" if (r["avg_cpu"] or 0) > 80 else None),
        }
        for r in resource_rows
    ]

    rec_rows = db.execute(
        text(
            """
            SELECT rec.code AS id,
                   r.resource_uid AS resource,
                   rec.issue,
                   rec.recommended_action AS action,
                   rec.supporting_evidence AS detail,
                   rec.priority,
                   rec.risk_level AS risk,
                   rec.confidence_pct AS confidence,
                   ROUND(rec.estimated_savings_usd * :fx)::int AS saving,
                   rec.status,
                   r.service,
                   r.environment
            FROM optimization_recommendations rec
            JOIN cloud_resources r ON r.id = rec.resource_id
            ORDER BY CASE rec.status WHEN 'Pending' THEN 0 WHEN 'Approved' THEN 1 ELSE 2 END, rec.estimated_savings_usd DESC
            """
        ),
        {"fx": USD_TO_INR},
    ).mappings().all()
    recommendations = [dict(r) for r in rec_rows]

    anom_rows = db.execute(
        text(
            """
            SELECT id::text AS id,
                   detected_day::text AS day,
                   service,
                   title,
                   explanation AS description,
                   severity,
                   ROUND(observed_value * :fx)::int AS cost_inr
            FROM anomalies
            ORDER BY detected_day DESC
            """
        ),
        {"fx": USD_TO_INR},
    ).mappings().all()
    anomalies = [dict(a) for a in anom_rows]

    pending_recs = [r for r in recommendations if r["status"] == "Pending"]
    approved_recs = [r for r in recommendations if r["status"] == "Approved"]
    ec2_list = [r for r in resources if r["service"] == "EC2"]
    idle_ec2 = [r for r in ec2_list if r["cpu"] < 10]
    unused_ebs = [r for r in resources if r["issue"] == "unused_storage"]

    # Enrich anomalies with live threshold alerts from current DB state
    extra_alerts = []
    if budget_util_pct >= 90:
        extra_alerts.append({
            "id": "alert-budget",
            "day": latest_day,
            "service": "Budget",
            "title": "Monthly budget threshold exceeded" if budget_util_pct >= 100 else "Approaching monthly budget",
            "description": f"30-day spend reached ₹{total_30_inr:,} ({budget_util_pct}% of ₹{round(budget_usd * USD_TO_INR):,} budget).",
            "severity": "red" if budget_util_pct >= 100 else "amber",
            "cost_inr": total_30_inr,
            "target": "Billing analytics",
        })
    if pending_recs:
        pending_sav = sum(r["saving"] for r in pending_recs)
        extra_alerts.append({
            "id": "alert-approvals",
            "day": latest_day,
            "service": "Governance",
            "title": f"{len(pending_recs)} optimization approvals pending",
            "description": f"Review pending actions to unlock ₹{pending_sav:,}/month in estimated savings.",
            "severity": "blue",
            "cost_inr": pending_sav,
            "target": "Approval center",
        })
    if idle_ec2:
        extra_alerts.append({
            "id": "alert-idle-ec2",
            "day": latest_day,
            "service": "EC2",
            "title": f"{len(idle_ec2)} idle compute instances detected",
            "description": f"{idle_ec2[0]['name']} and {max(len(idle_ec2) - 1, 0)} others average under 10% CPU.",
            "severity": "amber",
            "cost_inr": sum(r["monthly"] for r in idle_ec2),
            "target": "Resource monitoring",
        })
    if unused_ebs:
        extra_alerts.append({
            "id": "alert-unused-ebs",
            "day": latest_day,
            "service": "EBS",
            "title": f"{len(unused_ebs)} unattached storage volumes",
            "description": f"Unattached volumes are costing ₹{sum(r['monthly'] for r in unused_ebs):,}/month.",
            "severity": "amber",
            "cost_inr": sum(r["monthly"] for r in unused_ebs),
            "target": "Recommendations",
        })
    anomalies = extra_alerts + anomalies

    return {
        "summary": {
            "totalSpendInr": total_30_inr,
            "spendChangePct": spend_change_pct,
            "dailyAvgInr": daily_avg_inr,
            "budgetUtilPct": budget_util_pct,
            "budgetInr": round(budget_usd * USD_TO_INR),
            "potentialSavingsInr": sum(r["saving"] for r in pending_recs),
            "approvedSavingsInr": sum(r["saving"] for r in approved_recs),
            "pendingCount": len(pending_recs),
            "approvedCount": len(approved_recs),
            "resourceCount": len(resources),
            "underutilizedCount": sum(1 for r in ec2_list if r["cpu"] < 15),
            "avgCpuPct": round(sum(r["cpu"] for r in ec2_list) / max(len(ec2_list), 1), 1),
            "anomalyCount": len(anomalies),
            "projectedNextMonthInr": round(total_30_inr * 1.055),
            "latestDay": latest_day,
        },
        "spendTrend": spend_trend,
        "services": services,
        "resources": resources,
        "recommendations": recommendations,
        "anomalies": anomalies,
    }


@router.get("/api/dashboard")
def get_dashboard(range: str = Query("90d"), db: Session = Depends(get_db)):
    return build_dashboard_payload(db, range)


@router.patch("/api/recommendations/{rec_code}")
@router.put("/api/v1/approvals/{rec_code}/decision")
def decide_recommendation(rec_code: str, body: DecisionBody, db: Session = Depends(get_db)):
    if body.status not in ("Pending", "Approved", "Rejected"):
        raise HTTPException(status_code=400, detail="Invalid status")

    rec = db.execute(
        text(
            """
            UPDATE optimization_recommendations
            SET status = :status, updated_at = NOW()
            WHERE code = :code
            RETURNING id, code
            """
        ),
        {"status": body.status, "code": rec_code},
    ).fetchone()
    if not rec:
        raise HTTPException(status_code=404, detail="Recommendation not found")

    db.execute(
        text(
            """
            UPDATE approval_requests
            SET status = :status, decided_at = NOW()
            WHERE recommendation_id = :rec_id
            """
        ),
        {"status": body.status, "rec_id": rec.id},
    )
    db.commit()
    return {"id": rec.code, "status": body.status}


@router.post("/api/simulation/reset-approvals")
def reset_approvals(db: Session = Depends(get_db)):
    db.execute(text("UPDATE optimization_recommendations SET status = 'Pending', updated_at = NOW()"))
    db.execute(text("UPDATE approval_requests SET status = 'Pending', decided_at = NULL"))
    db.commit()
    return {"ok": True}
