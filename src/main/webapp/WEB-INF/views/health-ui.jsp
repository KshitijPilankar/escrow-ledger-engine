<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Milestone Escrow - Health</title>
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen flex items-center justify-center p-6">
<div class="bg-slate-900 border border-slate-800 rounded-xl p-8 max-w-md w-full shadow-lg">
    <h1 class="text-xl font-semibold text-emerald-400 mb-2">System Health</h1>
    <p class="text-slate-300 text-sm">
        <c:out value="${statusMessage}" />
    </p>
</div>
</body>
</html>
