USE ticket_otzo;

SELECT zone_name,
       MIN(price_amount) AS price,
       SUM(status = 'AVAILABLE') AS available
FROM ticket_seats
WHERE event_id = ${event_id}
GROUP BY zone_name
ORDER BY zone_name;
