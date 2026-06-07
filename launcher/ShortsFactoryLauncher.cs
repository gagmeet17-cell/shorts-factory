using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;

namespace ShortsFactoryLauncher
{
    internal static class Program
    {
        private const string AppUrl = "http://localhost:3000";
        private const string FallbackProjectRoot = @"D:\Codexmaster\shorts-factory";

        private static int Main(string[] args)
        {
            string projectRoot = FindProjectRoot();
            string targetUrl = BuildTargetUrl(args);

            Console.Title = "Shorts Factory";
            Console.WriteLine("Shorts Factory launcher");
            Console.WriteLine("Project: " + projectRoot);

            if (!Directory.Exists(projectRoot) || !File.Exists(Path.Combine(projectRoot, "package.json")))
            {
                Console.Error.WriteLine("Could not find the Shorts Factory project folder.");
                Console.Error.WriteLine("Expected package.json at: " + projectRoot);
                PauseIfInteractive();
                return 1;
            }

            if (!IsServerReady())
            {
                Console.WriteLine("Starting local app server...");
                StartServer(projectRoot);

                if (!WaitForServer())
                {
                    Console.Error.WriteLine("The app did not become ready at " + AppUrl + ".");
                    Console.Error.WriteLine("Check .codex-dev-server.log and .codex-dev-server.err.log in the project folder.");
                    PauseIfInteractive();
                    return 1;
                }
            }
            else
            {
                Console.WriteLine("Local app server is already running.");
            }

            Console.WriteLine("Opening " + targetUrl);
            if (!HasArg(args, "--no-open"))
            {
                OpenUrl(targetUrl);
            }

            return 0;
        }

        private static string FindProjectRoot()
        {
            DirectoryInfo current = new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory);
            while (current != null)
            {
                if (File.Exists(Path.Combine(current.FullName, "package.json")) &&
                    Directory.Exists(Path.Combine(current.FullName, "src")))
                {
                    return current.FullName;
                }

                current = current.Parent;
            }

            return FallbackProjectRoot;
        }

        private static string BuildTargetUrl(string[] args)
        {
            foreach (string arg in args)
            {
                if (arg.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                    arg.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                {
                    return arg;
                }

                if (arg.StartsWith("/", StringComparison.Ordinal))
                {
                    return AppUrl + arg;
                }
            }

            return AppUrl;
        }

        private static void StartServer(string projectRoot)
        {
            string command = "npm.cmd run dev >> .codex-dev-server.log 2>> .codex-dev-server.err.log";
            ProcessStartInfo startInfo = new ProcessStartInfo("cmd.exe", "/c " + command);
            startInfo.WorkingDirectory = projectRoot;
            startInfo.CreateNoWindow = true;
            startInfo.UseShellExecute = false;
            Process.Start(startInfo);
        }

        private static bool WaitForServer()
        {
            for (int i = 0; i < 60; i++)
            {
                if (IsServerReady())
                {
                    return true;
                }

                Thread.Sleep(500);
            }

            return false;
        }

        private static bool IsServerReady()
        {
            try
            {
                HttpWebRequest request = (HttpWebRequest)WebRequest.Create(AppUrl);
                request.Method = "GET";
                request.Timeout = 1000;
                using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                {
                    return (int)response.StatusCode >= 200 && (int)response.StatusCode < 500;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void OpenUrl(string url)
        {
            ProcessStartInfo startInfo = new ProcessStartInfo(url);
            startInfo.UseShellExecute = true;
            Process.Start(startInfo);
        }

        private static bool HasArg(string[] args, string expected)
        {
            foreach (string arg in args)
            {
                if (string.Equals(arg, expected, StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }
            }

            return false;
        }

        private static void PauseIfInteractive()
        {
            if (Environment.UserInteractive)
            {
                Console.WriteLine("Press any key to close.");
                Console.ReadKey(true);
            }
        }
    }
}
