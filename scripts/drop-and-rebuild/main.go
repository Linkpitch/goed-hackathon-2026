// drop-and-rebuild — destructively reset the hackathon database, then run
// the importer to recreate it from scratch. One-off helper for hackathon
// data-model rebuilds.
package main

import (
	"context"
	"fmt"
	"os"
	"os/exec"

	"github.com/jackc/pgx/v5"
)

func main() {
	port := 36421
	if len(os.Args) >= 2 {
		fmt.Sscanf(os.Args[1], "%d", &port)
	}
	ctx := context.Background()

	connStr := fmt.Sprintf("postgres://postgres:postgres@localhost:%d/postgres?sslmode=disable", port)
	conn, err := pgx.Connect(ctx, connStr)
	if err != nil {
		fmt.Fprintf(os.Stderr, "connect: %v\n", err)
		os.Exit(1)
	}

	if _, err := conn.Exec(ctx, "DROP DATABASE IF EXISTS hackathon WITH (FORCE)"); err != nil {
		fmt.Fprintf(os.Stderr, "drop: %v\n", err)
		os.Exit(1)
	}
	conn.Close(ctx)
	fmt.Println("dropped hackathon database")

	cmd := exec.Command("go", "run", ".")
	cmd.Dir = "../initial-import"
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		fmt.Fprintf(os.Stderr, "import: %v\n", err)
		os.Exit(1)
	}
}
