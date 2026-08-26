# Authentication Security

Password hashing uses bcrypt with a 12-round cost and length/complexity policy. The implemented middleware fails closed and accepts authorization context only from verified access tokens. Full login/session and reset controls remain pending Identity Core implementation.
