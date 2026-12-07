"""Las pruebas nunca envían correos reales ni avisos a Make, aunque backend/.env los tenga configurados.

Se vacían antes de que config.py cargue .env (load_dotenv no pisa variables que ya existen).
Las pruebas que necesitan SMTP usan un servidor falso (tests/test_portal_ecommerce.py).
"""

import os

for _variable in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "MAKE_WEBHOOK_SEGUIMIENTO_URL", "MAKE_WEBHOOK_ROAS_URL"):
    os.environ[_variable] = ""
