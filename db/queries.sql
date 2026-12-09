-- Consultas prontas (também usadas pela API em /api/admin/stats).

-- Total de convidados confirmados
SELECT COUNT(*) AS confirmados FROM guests WHERE attending = 1;

-- Total de recusas
SELECT COUNT(*) AS recusas FROM guests WHERE attending = 0;

-- Total de acompanhantes
SELECT COUNT(*) AS acompanhantes FROM guests WHERE attending = 1 AND has_companion = 1;

-- Total geral de pessoas confirmadas (convidados + acompanhantes)
SELECT SUM(1 + has_companion) AS total_pessoas FROM guests WHERE attending = 1;

-- Lista completa, mais recentes primeiro
SELECT * FROM guests ORDER BY created_at DESC;
