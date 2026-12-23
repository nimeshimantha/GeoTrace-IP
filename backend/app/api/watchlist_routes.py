from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.schemas.ip import (
    AlertEventResponse,
    ErrorResponse,
    WatchlistCreateRequest,
    WatchlistItemResponse,
    WatchlistScanResponse,
)
from app.services.watchlist_service import WatchlistService

router = APIRouter(prefix="/api", tags=["Watchlist & Alerts"])


def get_watchlist_service(request: Request) -> WatchlistService:
    return request.app.state.watchlist_service


@router.get(
    "/watchlist",
    response_model=list[WatchlistItemResponse],
    summary="List all watched IPs and domains",
)
def list_watchlist(
    db: Session = Depends(get_db),
    service: WatchlistService = Depends(get_watchlist_service),
) -> list[WatchlistItemResponse]:
    return service.list_items(db)


@router.post(
    "/watchlist",
    response_model=WatchlistItemResponse,
    status_code=201,
    responses={400: {"model": ErrorResponse}},
    summary="Add an IP or domain to the watchlist",
)
def add_watchlist_item(
    payload: WatchlistCreateRequest,
    db: Session = Depends(get_db),
    service: WatchlistService = Depends(get_watchlist_service),
) -> WatchlistItemResponse:
    try:
        return service.add_item(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete(
    "/watchlist/{item_id}",
    status_code=204,
    responses={404: {"model": ErrorResponse}},
    summary="Remove a target from the watchlist",
)
def delete_watchlist_item(
    item_id: int,
    db: Session = Depends(get_db),
    service: WatchlistService = Depends(get_watchlist_service),
) -> None:
    deleted = service.delete_item(db, item_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Watchlist item not found.")


@router.post(
    "/watchlist/{item_id}/scan",
    response_model=WatchlistScanResponse,
    responses={404: {"model": ErrorResponse}},
    summary="Trigger an immediate rescan and change detection check",
)
async def scan_watchlist_item(
    item_id: int,
    db: Session = Depends(get_db),
    service: WatchlistService = Depends(get_watchlist_service),
) -> WatchlistScanResponse:
    result = await service.scan_item(db, item_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Watchlist item not found.")
    return result


@router.get(
    "/alerts",
    response_model=list[AlertEventResponse],
    summary="List recent threat change alert events",
)
def list_alerts(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    service: WatchlistService = Depends(get_watchlist_service),
) -> list[AlertEventResponse]:
    return service.list_alerts(db, limit=limit)
